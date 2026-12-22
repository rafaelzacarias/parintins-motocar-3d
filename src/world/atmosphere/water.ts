/**
 * The Amazon: one opaque plane of silty water reflecting the analytic sky and the cloud panorama, plus the far
 * banks and islands. Two draw calls.
 */
import * as THREE from 'three';
import type { FrameCtx, Quality } from '../../core/contracts';
import { G } from '../../gfx/globals';
import { WATER_Y } from '../terrain';
import { bakeNoise, bakeWaves } from './bake';
import { createFarBanks } from './banks';
import { shoreGlsl, shoreTexture } from './shore';
import { skyGlsl } from './sky';
import { S } from './state';

const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vWorld;
void main() {
	vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
	vWorld = worldPosition.xyz;
	vec4 mvPosition = viewMatrix * worldPosition;
	vec3 transformedNormal = normalMatrix * vec3( 0.0, 1.0, 0.0 );
	#include <shadowmap_vertex>
	gl_Position = projectionMatrix * mvPosition;
	#ifndef USE_REVERSED_DEPTH_BUFFER
		// The horizon may lie beyond the far plane: pin it there instead of clipping.
		gl_Position.z = min( gl_Position.z, gl_Position.w * 0.999999 );
	#endif
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${skyGlsl}
${shoreGlsl}
varying vec3 vWorld;
uniform sampler2D uWaves;
uniform vec3 uLight, uLightDir, uAmbient;
uniform float uRain, uWind;

float hash21( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}

// Expanding rings from random drops; returns a slope.
vec2 ripples( vec2 p, float seed ) {
	vec2 id = floor( p ), f = fract( p ) - 0.5;
	float phase = hash21( id + seed ), t = uTime * 1.5 + phase * 7.0;
	vec2 c = ( vec2( hash21( id + floor( t ) * 7.1 + seed ), hash21( id + floor( t ) * 3.3 + seed + 5.0 ) ) - 0.5 ) * 0.5;
	t = fract( t );
	vec2 r = f - c;
	float d = length( r ), front = t * 0.42;
	float ring = ( d - front ) * 42.0;
	return r / max( d, 1e-3 ) * sin( ring ) * exp( - ring * ring * 0.09 ) * ( 1.0 - t ) * smoothstep( 0.0, 0.06, front );
}

void main() {
	vec2 p = vWorld.xz;
	vec3 ray = vWorld - cameraPosition;
	float dist = length( ray );
	vec3 v = - ray / dist;
	vec2 shore = shoreAt( p );
	float edge = shore.g;

	// Sheltered water: the lake in the south barely moves, the lagoon a little more, the river runs east.
	float lake = smoothstep( 640.0, 690.0, p.y ) * ( 1.0 - smoothstep( 440.0, 500.0, p.x ) );
	float lagoon = smoothstep( 430.0, 520.0, p.x ) * smoothstep( - 40.0, 90.0, p.y );
	float river = 1.0 - max( lake, lagoon * 0.75 );
	float t = uTime;
	vec2 flow = vec2( mix( 0.12, 1.0, river ), 0.05 );

	// Broad current patterns: bent, stretched along x and sliding downstream.
	vec2 c = ( p - flow * t * 0.9 ) * vec2( 1.0 / 620.0, 1.0 / 210.0 );
	vec4 n0 = texture2D( uNoise, c );
	vec4 n1 = texture2D( uNoise, c * vec2( 2.3, 3.1 ) + n0.rb * 0.16 );
	// Glassy boils and slicks between rippled water.
	float slick = smoothstep( 0.42, 0.72, n1.r * 0.6 + n0.b * 0.4 );

	float gust = 0.72 + 0.55 * uWind + 0.5 * uStorm;
	vec4 w0 = texture2D( uWaves, ( p - flow * t * 1.25 ) / 47.0 );
	vec4 w1 = texture2D( uWaves, ( mat2( 0.921, 0.39, - 0.39, 0.921 ) * p - flow * t * 0.8 ) / 17.3 );
	vec4 w2 = texture2D( uWaves, ( mat2( 0.8, - 0.6, 0.6, 0.8 ) * p - vec2( t * 0.55, - t * 0.21 ) ) / 5.1 );
	// Short waves fade into the roughness with distance, which keeps the far river silky instead of grainy.
	vec3 keep = vec3( mix( 0.55, 1.0, smoothstep( 900.0, 120.0, dist ) ), mix( 0.22, 1.0, smoothstep( 260.0, 40.0, dist ) ), smoothstep( 90.0, 14.0, dist ) );
	vec3 amp = vec3( 0.42, 0.62, 0.5 ) * gust * mix( 0.3, 1.0, river ) * mix( 1.0, 0.45, slick );
	vec3 a = amp * keep;
	vec2 slope = w0.xy * a.x + ( w1.xy * mat2( 0.921, 0.39, - 0.39, 0.921 ) ) * a.y + ( w2.xy * mat2( 0.8, - 0.6, 0.6, 0.8 ) ) * a.z;
	// Slope variance that the mip levels (and the fade above) averaged away widens the highlights instead.
	vec3 lost = max( vec3( w0.a, w1.a, w2.a ) - keep * keep * vec3( dot( w0.xy, w0.xy ), dot( w1.xy, w1.xy ), dot( w2.xy, w2.xy ) ), 0.0 );
	float rough = 0.0011 + 0.8 * dot( lost, amp * amp );

	if ( uRain > 0.0 ) {
		float near = smoothstep( 70.0, 12.0, dist ) * uRain;
		if ( near > 0.0 ) slope += ( ripples( p * 1.7, 1.0 ) + ripples( p * 2.9 + 0.5, 9.0 ) + 0.7 * ripples( p * 4.3 + 0.2, 17.0 ) ) * 0.2 * near;
		rough += 0.02 * uRain;
	}

	vec3 n = normalize( vec3( - slope.x, 1.0, - slope.y ) );
	// Facets that would face away from the eye are hidden behind others.
	n = normalize( n + v * max( 0.0, 0.02 - dot( n, v ) ) * 1.05 );
	float nv = max( dot( n, v ), 0.0 );
	float fresnel = 0.02 + 0.98 * pow( 1.0 - nv, 5.0 ) / ( 1.0 + 9.0 * sqrt( rough ) );

	vec3 r = reflect( - v, n );
	r.y = abs( r.y ) + 0.012 + 0.6 * sqrt( rough );
	r = normalize( r );
	vec3 sky = skyGradient( r );
	vec3 mirror = sky + fogGlow( r ) * 0.35;
	#ifndef WATER_LITE
		vec4 cl = cumulus( r, sky, 2.0 + 12.0 * sqrt( rough ), 0.0 );
		mirror = mirror * ( 1.0 - cl.a ) + cl.rgb;
	#endif
	if ( uStorm > 0.0 ) mirror = mix( mirror, stormDeck( r, sky ), smoothstep( 0.0, 0.8, uStorm ) );
	// The forest on the far shore darkens the lowest reflections.
	float toBank = max( 2150.0 - length( p ), 60.0 );
	// Under a high sun the river shows its own colour; at golden hour it is all sky.
	fresnel *= mix( 1.0, 0.66, smoothstep( 0.3, 0.75, uLightDir.y ) );
	mirror *= 1.0 - 0.72 * smoothstep( 34.0 / toBank + 0.012, 6.0 / toBank, r.y - 0.012 - 0.6 * sqrt( rough ) );

	float shadow = getShadowMask();
	float sunUp = max( uLightDir.y, 0.0 );
	vec3 down = uLight * ( 0.25 + 0.75 * sunUp ) * sqrt( sunUp ) * mix( 0.35, 1.0, shadow ) + uAmbient;

	// Silt: cafe-com-leite where the river is busy, dark tea where it stands, a green-black vein in between.
	float vein = smoothstep( 0.5, 0.64, n0.r + 0.22 * ( n1.b - 0.5 ) );
	vec3 silt = mix( vec3( 0.054, 0.0395, 0.0185 ), vec3( 0.036, 0.0285, 0.0145 ), n1.r );
	silt = mix( silt, vec3( 0.012, 0.0165, 0.0085 ), vein * 0.8 );
	silt = mix( silt, vec3( 0.018, 0.026, 0.0125 ), max( lake * 0.85, lagoon * 0.7 ) );
	float shallow = exp( - max( edge, 0.0 ) * 0.5 );
	silt = mix( silt, vec3( 0.092, 0.069, 0.036 ), shallow * 0.7 );
	// Wave relief in the body colour, and light leaking through the faces turned to the sun.
	float leak = dot( slope, - uLightDir.xz );
	vec3 body = silt * down * ( 0.55 + 0.6 * w0.b + 0.36 * w1.b ) * max( 1.0 + 1.5 * leak, 0.4 ) + silt * uLight * max( leak, 0.0 ) * 0.9 * shadow;

	vec3 color = mix( body, mirror, fresnel );

	// Glitter: GGX lobe over the resolved waves; the unresolved ones are in the roughness.
	vec3 h = normalize( uLightDir + v );
	float nh = max( dot( n, h ), 0.0 ), nl = max( dot( n, uLightDir ), 0.0 );
	float a2 = clamp( rough * 1.6, 0.0009, 0.25 );
	float q = nh * nh * ( a2 - 1.0 ) + 1.0;
	float lobe = a2 / ( PI * q * q );
	float fh = 0.02 + 0.98 * pow( 1.0 - max( dot( h, v ), 0.0 ), 5.0 );
	float vis = 0.25 / max( mix( nl, 1.0, sqrt( a2 ) * 0.5 ) * mix( nv, 1.0, sqrt( a2 ) * 0.5 ), 0.03 );
	color += uLight * min( lobe * fh * vis * nl, 14.0 ) * shadow;

	// Foam: threads drawn out by the current, and lace lapping at the shore.
	float thread = 1.0 - abs( texture2D( uNoise, c * vec2( 1.7, 9.0 ) + n0.rb * 0.5 ).r * 2.0 - 1.0 );
	float lace = texture2D( uNoise, ( p - flow * t * 0.5 ) / 9.0 ).g * 0.6 + texture2D( uNoise, p / 3.7 + t * 0.012 ).g * 0.4;
	float foam = smoothstep( 0.93, 1.0, thread ) * smoothstep( 0.45, 0.75, n1.b ) * smoothstep( 0.4, 0.85, lace ) * 0.3 * river * smoothstep( 520.0, 140.0, dist );
	float lap = edge - 0.55 - 0.4 * sin( t * 0.7 + n1.r * 18.0 ) - 1.1 * ( lace - 0.5 );
	foam = max( foam, smoothstep( 0.5, 0.05, abs( lap ) ) * smoothstep( 0.5, 0.72, lace ) * 0.5 * smoothstep( 260.0, 60.0, dist ) );
	foam = max( foam, exp( - max( edge, 0.0 ) * 3.2 ) * smoothstep( 0.45, 0.75, lace ) * 0.5 );
	foam = max( foam, uStorm * smoothstep( 0.66, 0.86, w0.b * 0.6 + w1.b * 0.4 ) * smoothstep( 0.4, 0.7, lace ) * 0.5 );
	color = mix( color, vec3( 0.2, 0.175, 0.14 ) * down, foam );

	color = mix( color, fogHaze( - v ), fogAmount( ray ) );
	gl_FragColor = vec4( color, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** Concentric rings: only the outermost triangles get their depth pinned to the far plane. */
function waterGeometry(): THREE.BufferGeometry {
  const radii = [0, 260, 620, 1050, 1600, 2300, 3300];
  const n = 40;
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  for (let r = 1; r < radii.length; r++) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pos.push(Math.cos(a) * radii[r], 0, Math.sin(a) * radii[r]);
    const at = (ring: number, k: number) => (ring === 0 ? 0 : 1 + (ring - 1) * n + (k % n));
    idx.push(at(r, i), at(r - 1, i), at(r, i + 1));
    if (r > 1) idx.push(at(r - 1, i), at(r - 1, i + 1), at(r, i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function createWater(quality: Quality): { mesh: THREE.Object3D; update(ctx: FrameCtx, sunDir: THREE.Vector3, sunColor: THREE.Color): void } {
  const light = { value: new THREE.Color() };
  const lightDir = { value: new THREE.Vector3(0, 1, 0) };
  const rain = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'Water',
    vertexShader,
    fragmentShader,
    lights: true,
    defines: quality === 'low' ? { WATER_LITE: 1 } : {},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...S, uTime: G.uTime, uRain: rain, uWind: G.uWind,
      uLight: light, uLightDir: lightDir,
      uShore: { value: shoreTexture() },
    },
  });
  const plane = new THREE.Mesh(waterGeometry(), material);
  plane.name = 'river';
  plane.position.y = WATER_Y;
  plane.receiveShadow = true;
  plane.frustumCulled = false;
  // After the land, which hides most of it, and before the sky.
  plane.renderOrder = 900;
  plane.onBeforeRender = (renderer) => {
    S.uNoise.value ??= bakeNoise(renderer);
    S.uWaves.value ??= bakeWaves(renderer);
  };
  const mesh = new THREE.Group();
  mesh.name = 'water';
  mesh.add(plane, createFarBanks());
  return {
    mesh,
    update(ctx, sunDir, sunColor) {
      // Atmosphere publishes the light with its intensity; a bare colour is only used without one.
      const lit = S.uLight.value;
      light.value.copy(lit.r + lit.g + lit.b > 0 ? lit : sunColor);
      lightDir.value.copy(sunDir);
      rain.value = ctx.rain;
    },
  };
}
