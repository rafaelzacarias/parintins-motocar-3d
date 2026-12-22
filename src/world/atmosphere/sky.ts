/** The sky: gradient, sun, moon, stars, Milky Way, relit cloud panorama, cirrus and the storm deck in one draw call. */
import * as THREE from 'three';
import { fogGlsl } from '../../gfx/fog';
import { G } from '../../gfx/globals';
import { screenTriangle } from './bake';
import { cloudMapGlsl } from './clouds';
import { S } from './state';

/** Sky functions that only need the shared uniforms; the water reflects the very same sky. */
export const skyGlsl = /* glsl */ `
#define TAU 6.2831853
${fogGlsl}
${cloudMapGlsl}
uniform vec3 uLow, uLowSun, uMid, uZenith, uCloudSun, uCloudShade, uCirrus;
uniform float uDrift, uStorm, uTime;
uniform vec4 uBolt;
uniform sampler2D uNoise, uCloudA, uCloudB;

vec3 skyGradient( vec3 d ) {
	float h = max( d.y, 0.0 );
	float side = fogSunSide( d );
	vec3 c = mix( fogColor, fogSun[ 1 ].rgb, side );
	c = mix( c, mix( uLow, uLowSun, side ), 1.0 - exp( - h * 13.0 ) );
	// With the sun up, red leaves the sky first and blue arrives last: gold turns to pale jade before it turns to blue.
	// At sunset all channels move together, and the crossing is pink.
	float clean = smoothstep( 0.05, 0.2, fogSun[ 0 ].y );
	c = mix( c, uMid, smoothstep( vec3( 0.04 ), mix( vec3( 0.46 ), vec3( 0.32, 0.47, 0.54 ), clean ), vec3( h ) ) );
	return mix( c, uZenith, smoothstep( 0.22, 0.95, h ) );
}

// Sheet lightning, brightest around the azimuth of the strike.
float sheet( vec3 d ) {
	float a = atan( d.z, d.x ) - uBolt.x;
	a = abs( a - TAU * floor( a / TAU + 0.5 ) );
	return uBolt.z * exp( - a * a * 1.6 ) * exp( - d.y * 1.4 );
}

// Panorama relit by the sun or moon. Premultiplied; sky is what lies behind, used as aerial haze.
vec4 cumulus( vec3 d, vec3 sky, float lod, float wobble ) {
	float el = asin( clamp( d.y, 0.0, 1.0 ) );
	if ( el >= CLOUD_EL ) return vec4( 0.0 );
	vec2 uv = vec2( atan( d.z, d.x ) / TAU + uDrift, cloudV( el ) );
	vec2 n = textureLod( uNoise, uv * vec2( 40.0, 6.0 ) + vec2( uTime * 0.0021, - uTime * 0.0034 ), 0.0 ).rg - 0.5;
	uv += n * vec2( 0.0011, 0.0085 ) * wobble;
	vec4 a = textureLod( uCloudA, uv, lod );
	vec4 b = textureLod( uCloudB, uv, lod );
	if ( a.a < 0.003 ) return vec4( 0.0 );
	float cover = min( a.a * 1.05, 1.0 );
	a.rgb *= a.rgb;
	b.rgb *= b.rgb;
	vec3 L = fogSun[ 0 ].xyz;
	vec2 out2 = normalize( d.xz + 1e-5 );
	vec3 s = vec3( dot( L.xz, vec2( - out2.y, out2.x ) ), L.y, - dot( L.xz, out2 ) );
	vec3 w = s * s;
	float mu = max( dot( d, L ), 0.0 );
	float rim = 1.0 + 1.1 * pow( mu, 6.0 ) + 4.5 * pow( mu, 40.0 );
	float lit = w.x * ( s.x > 0.0 ? a.r : b.r ) + w.z * ( s.z > 0.0 ? a.b : b.g * rim );
	// From below, light reaches what the viewer sees but the zenith does not.
	lit += w.y * ( s.y > 0.0 ? a.g : max( a.b - 0.6 * a.g, 0.0 ) );
	vec3 c = lit * uCloudSun + ( 0.34 * a.a + 0.95 * a.g ) * uCloudShade;
	c += ( a.a - 0.5 * a.g ) * sheet( d ) * vec3( 0.75, 0.85, 1.25 );
	float haze = 1.0 - exp( - 1.5 * b.b / a.a - 9.0 * exp( - d.y * 30.0 ) * 0.09 );
	return vec4( mix( c, sky * cover, haze ), cover );
}

// Low overcast: heavy rolls receding to a pale slit at the horizon, where the rain has not arrived yet.
vec3 stormDeck( vec3 d, vec3 sky ) {
	float h = max( d.y, 0.0 );
	vec2 p = d.xz / ( h + 0.07 );
	vec2 drift = vec2( uTime * 0.012, uTime * 0.004 );
	float big = textureLod( uNoise, p * 0.037 + drift * 0.35, 0.0 ).r;
	float roll = textureLod( uNoise, p * 0.105 + drift + big * 0.16, 0.0 ).g;
	float wisp = textureLod( uNoise, p * vec2( 0.27, 0.21 ) + drift * 1.7 + roll * 0.12, 0.0 ).b;
	float n = big * 0.5 + roll * 0.36 + wisp * 0.14;
	float shade = mix( 0.3, 1.55, smoothstep( 0.3, 0.76, n ) );
	float low = exp( - h * 9.0 );
	vec3 c = uCloudShade * shade * mix( 1.0, 1.5, low );
	c = mix( c, sky, smoothstep( 0.1, 0.0, h ) * 0.9 );
	// Rain shafts hanging from the deck.
	float az = atan( d.z, d.x ) / TAU;
	float shaft = textureLod( uNoise, vec2( az * 4.0 - h * 0.35 + uTime * 0.0012, 0.37 ), 0.0 ).r;
	c = mix( c, uCloudShade * 0.62, 0.8 * smoothstep( 0.5, 0.82, shaft ) * smoothstep( 0.24, 0.06, h ) );
	return c + sheet( d ) * ( 0.3 + 1.4 * n * n ) * vec3( 0.75, 0.85, 1.25 );
}
`;

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() {
	vec2 p = position.xy;
	vec3 ray = vec3( ( p.x + projectionMatrix[ 2 ].x ) / projectionMatrix[ 0 ].x, ( p.y + projectionMatrix[ 2 ].y ) / projectionMatrix[ 1 ].y, - 1.0 );
	vDir = ray * mat3( viewMatrix );
	#ifdef USE_REVERSED_DEPTH_BUFFER
		gl_Position = vec4( p, 0.0, 1.0 );
	#else
		gl_Position = vec4( p, 1.0, 1.0 );
	#endif
}
`;

const fragmentShader = /* glsl */ `
${skyGlsl}
varying vec3 vDir;
uniform vec3 uSunDir, uDisc, uMoonDir, uGround;
uniform float uMoon, uStars;
uniform vec2 uSpin;

float hash21( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}

// One star at most per cell of a cube-mapped grid, never smaller than a pixel.
vec3 starLayer( vec3 d, float cells, float chance, float px, float gain ) {
	vec3 a = abs( d );
	vec2 uv = a.x > a.y && a.x > a.z ? d.yz / a.x : a.y > a.z ? d.xz / a.y : d.xy / a.z;
	float face = a.x > a.y && a.x > a.z ? sign( d.x ) : a.y > a.z ? 3.0 + sign( d.y ) : 6.0 + sign( d.z );
	vec2 p = ( uv + 1.0 ) * cells;
	vec2 id = floor( p ) + face * 517.0;
	float r = hash21( id );
	if ( r > chance ) return vec3( 0.0 );
	float r2 = hash21( id + 71.7 ), r3 = hash21( id + 13.3 );
	vec2 c = 0.25 + 0.5 * vec2( r2, r3 );
	float dist = length( fract( p ) - c ) / cells;
	float mag = pow( hash21( id + 7.7 ), 7.0 );
	float size = max( px * 0.75, 0.0007 + 0.0011 * mag );
	float spot = exp( - dist * dist / ( size * size ) * 2.2 );
	float twinkle = 1.0 + 0.4 * sin( uTime * ( 2.0 + 5.0 * r2 ) + r3 * 90.0 );
	vec3 tint = mix( vec3( 1.0, 0.78, 0.58 ), vec3( 0.66, 0.8, 1.0 ), r3 );
	return tint * spot * twinkle * gain * ( 0.12 + 1.9 * mag );
}

vec3 nightSky( vec3 d, float px ) {
	d.xy = vec2( d.x * uSpin.x - d.y * uSpin.y, d.x * uSpin.y + d.y * uSpin.x );
	const vec3 pole = vec3( 0.52, 0.36, 0.774 );
	vec3 e = normalize( cross( pole, vec3( 0.0, 1.0, 0.0 ) ) );
	float lat = dot( d, pole );
	float lon = atan( dot( d, cross( pole, e ) ), dot( d, e ) );
	vec2 q = vec2( lon * 0.3183, lat * 0.9 );
	float cloud = textureLod( uNoise, q, 0.0 ).r;
	float fine = textureLod( uNoise, q * 2.7 + 0.3, 0.0 ).b;
	float core = 0.65 + 0.35 * cos( lon - 0.9 );
	float band = exp( - lat * lat * mix( 34.0, 16.0, core ) );
	// The Great Rift: dark dust snaking along the plane.
	float rift = lat + ( cloud - 0.5 ) * 0.2;
	float dust = smoothstep( 0.0, 0.085, abs( rift ) + ( fine - 0.45 ) * 0.09 );
	float glow = band * core * mix( 0.25, 1.0, dust ) * ( 0.35 + 0.95 * cloud * fine * 1.7 );
	vec3 c = glow * mix( vec3( 0.03, 0.043, 0.078 ), vec3( 0.082, 0.062, 0.058 ), exp( - lat * lat * 90.0 ) * core );
	c += starLayer( d, 44.0, 0.3, px, 0.5 );
	c += starLayer( d.yzx, 105.0, 0.08 + 0.4 * band * dust, px, 0.16 );
	return c;
}

void main() {
	vec3 d = normalize( vDir );
	float px = 0.5 * length( fwidth( vDir ) );
	vec3 up = vec3( d.x, max( d.y, 0.0 ), d.z );
	vec3 sky = skyGradient( up );
	float mu = dot( d, uSunDir );

	#ifndef SKY_PROBE
		float night = uStars * smoothstep( 0.0, 0.22, d.y );
		vec3 m = d - uMoonDir * dot( d, uMoonDir );
		float mr = length( m ) / 0.0245;
		float disc = dot( d, uMoonDir ) > 0.0 ? smoothstep( 1.0 + px * 45.0, 1.0 - px * 45.0, mr ) * uMoon : 0.0;
		if ( night > 0.0 ) sky += nightSky( d, px ) * night * ( 1.0 - disc );
		if ( disc > 0.0 ) {
			vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), uMoonDir ) );
			vec2 q = vec2( dot( m, right ), m.y ) / 0.0245;
			float maria = smoothstep( 0.42, 0.72, textureLod( uNoise, q * 0.16 + vec2( 0.27, 0.61 ), 0.0 ).r );
			float pits = textureLod( uNoise, q * 0.42, 0.0 ).g;
			vec3 face = vec3( 1.5, 1.52, 1.5 ) * ( 0.74 + 0.36 * pits ) * mix( 1.0, 0.5, maria ) * sqrt( max( 1.0 - mr * mr * 0.55, 0.0 ) );
			sky = mix( sky, face, disc );
		}
	#endif

	vec3 glow = fogGlow( up );
	#ifndef SKY_PROBE
		// Faint shafts fanning out from a low sun.
		vec3 aside = normalize( cross( vec3( 0.0, 1.0, 0.0 ), fogSun[ 0 ].xyz ) );
		vec2 polar = vec2( dot( d, aside ), dot( d, cross( fogSun[ 0 ].xyz, aside ) ) );
		float shafts = textureLod( uNoise, vec2( atan( polar.y, polar.x ) / TAU * 3.0, 0.23 + uTime * 0.0012 ), 0.0 ).r;
		glow *= 1.0 + ( shafts - 0.5 ) * 0.9 * smoothstep( 0.03, 0.22, length( polar ) );
	#endif
	vec3 behind = sky + glow;

	// Cirrus: combed streaks on a high plane.
	vec2 p = up.xz / ( up.y + 0.09 );
	vec2 q = vec2( p.x * 0.9 + p.y * 0.42, p.y * 0.9 - p.x * 0.42 ) + vec2( uTime * 0.0011, 0.0 );
	float warp = textureLod( uNoise, q * 0.035, 0.0 ).b;
	float comb = textureLod( uNoise, q * vec2( 0.028, 0.17 ) + vec2( warp * 0.35, warp * 0.22 ), 0.0 ).r;
	float hair = textureLod( uNoise, q * vec2( 0.1, 0.62 ) + warp * 0.5, 0.0 ).b;
	float patches = smoothstep( 0.47, 0.84, textureLod( uNoise, q * 0.021 + 0.4, 0.0 ).r + 0.34 * ( comb - 0.5 ) );
	float cirrus = patches * smoothstep( 0.3, 0.85, comb * 0.66 + hair * 0.34 ) * smoothstep( 0.05, 0.3, up.y );
	behind = mix( behind, uCirrus * ( 0.78 + 0.5 * pow( max( mu, 0.0 ), 10.0 ) ), cirrus * 0.6 );

	#ifndef SKY_PROBE
		float ang = acos( clamp( mu, - 1.0, 1.0 ) );
		behind += uDisc * ( smoothstep( 0.0125, 0.0105, ang ) + 0.012 * exp( - ang * 55.0 ) + 0.0035 * exp( - ang * 14.0 ) );
	#endif

	vec4 cl = cumulus( up, sky + glow * 0.6, SKY_LOD, 1.0 );
	vec3 c = behind * ( 1.0 - cl.a ) + cl.rgb;

	if ( uStorm > 0.0 ) {
		float cover = smoothstep( 0.0, 0.75, uStorm + 0.25 * ( textureLod( uNoise, p * 0.05, 0.0 ).r - 0.5 ) * step( uStorm, 0.99 ) );
		c = mix( c, stormDeck( up, skyGradient( up ) ), cover );
	}

	#ifdef SKY_PROBE
		c = mix( uGround, c, smoothstep( - 0.05, 0.02, d.y ) );
	#else
		if ( uBolt.w > 0.0 ) {
			float a = atan( d.z, d.x ) - uBolt.x;
			a -= TAU * floor( a / TAU + 0.5 );
			float path = ( textureLod( uNoise, vec2( d.y * 1.1 + uBolt.y, uBolt.y * 3.1 ), 0.0 ).r - 0.5 ) * 0.3
				+ ( textureLod( uNoise, vec2( d.y * 5.0 + uBolt.y, uBolt.y * 7.7 ), 0.0 ).b - 0.5 ) * 0.055;
			float off = abs( a - path );
			float core = smoothstep( 0.0035 + px, 0.0, off ) + 0.09 * exp( - off * 42.0 );
			c += uBolt.w * core * smoothstep( 0.44, 0.36, d.y ) * vec3( 5.0, 5.6, 8.0 );
		}
		// Breaks up 8-bit banding in the smooth gradients.
		c *= 1.0 + ( hash21( gl_FragCoord.xy + fract( uTime ) * 61.0 ) - 0.5 ) * 0.016;
	#endif

	gl_FragColor = vec4( max( c, 0.0 ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

export const groundColor = { value: new THREE.Color() };

/** `probe`: variant rendered into the environment map. No sun disc or stars (lights cover them), ground below the horizon. */
export function createSkyMesh(probe = false): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    name: probe ? 'SkyProbe' : 'Sky',
    vertexShader,
    fragmentShader,
    defines: probe ? { SKY_PROBE: 1, SKY_LOD: '3.0' } : { SKY_LOD: '0.0' },
    uniforms: { ...S, uTime: G.uTime, uGround: groundColor },
    depthWrite: false,
    depthTest: !probe,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(screenTriangle(), material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  // Last of the opaque objects, so only the visible sky is shaded.
  mesh.renderOrder = 1000;
  mesh.raycast = () => {};
  return mesh;
}
