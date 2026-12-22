/**
 * The Amazon: one opaque plane of silty water in flat shapes under the colours of the sky, plus the far banks and
 * islands. Two draw calls.
 */
import * as THREE from 'three';
import type { FrameCtx } from '../../core/contracts';
import { G } from '../../gfx/globals';
import { toonGlsl } from '../../gfx/toon';
import { WATER_Y } from '../terrain';
import { bakeNoise } from './bake';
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
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${skyGlsl}
${shoreGlsl}
${toonGlsl}
varying vec3 vWorld;
uniform vec3 uLight, uLightDir, uAmbient;
uniform float uRain, uWind;

float hash21( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}

// Thin rings spreading from random drops.
float ripples( vec2 p, float seed ) {
	vec2 id = floor( p ), f = fract( p ) - 0.5;
	float t = uTime * 1.5 + hash21( id + seed ) * 7.0;
	vec2 c = ( vec2( hash21( id + floor( t ) * 7.1 + seed ), hash21( id + floor( t ) * 3.3 + seed + 5.0 ) ) - 0.5 ) * 0.5;
	t = fract( t );
	return step( abs( length( f - c ) - t * 0.4 ), 0.035 * ( 1.0 - t ) );
}

void main() {
	vec2 p = vWorld.xz;
	vec3 ray = vWorld - cameraPosition;
	float dist = length( ray );
	vec3 v = - ray / dist;
	float edge = shoreAt( p ).g;

	// Sheltered water: the lake in the south barely moves, the lagoon a little more, the river runs east.
	float lake = smoothstep( 640.0, 690.0, p.y ) * ( 1.0 - smoothstep( 440.0, 500.0, p.x ) );
	float lagoon = smoothstep( 430.0, 520.0, p.x ) * smoothstep( - 40.0, 90.0, p.y );
	float river = 1.0 - max( lake, lagoon * 0.75 );
	float t = uTime;
	vec2 flow = vec2( mix( 0.12, 1.0, river ), 0.05 );

	// Two waters that run side by side without mixing: cafe-com-leite and dark tea.
	vec2 c = ( p - flow * t * 0.9 ) * vec2( 1.0 / 620.0, 1.0 / 210.0 );
	float n0 = texture2D( uNoise, c ).r;
	float n1 = texture2D( uNoise, c * vec2( 2.3, 3.1 ) + n0 * 0.16 ).b;
	vec3 silt = mix( vec3( 0.105, 0.075, 0.036 ), vec3( 0.042, 0.05, 0.03 ), toonStep( n0 + 0.22 * ( n1 - 0.5 ) - 0.56 ) );
	silt = mix( silt, vec3( 0.03, 0.055, 0.036 ), max( lake, lagoon ) * 0.8 );
	silt = mix( silt, silt * 1.35 + vec3( 0.02, 0.014, 0.006 ), toonStep( 2.0 + 1.6 * n1 - edge ) );

	// Wavelets are flat strokes across the current, drawn at two sizes that take turns as the distance grows.
	float octave = log2( max( dist, 12.0 ) / 12.0 ), o = floor( octave );
	vec2 q = ( p - flow * t * 1.1 ) * vec2( 1.0 / 26.0, 1.0 / 7.5 ), dx = dFdx( q ) * 3.0, dy = dFdy( q ) * 3.0;
	float s0 = exp2( - o ), s1 = s0 * 0.5;
	// Explicit, generous gradients: no seam where the sizes change hands, and no ragged edges.
	vec4 w = mix( textureGrad( uNoise, q * s0 + 0.37 * o, dx * s0, dy * s0 ), textureGrad( uNoise, q * s1 + 0.37 * ( o + 1.0 ), dx * s1, dy * s1 ), octave - o );
	float calm = mix( 0.09, 0.0, river ) - 0.05 * uWind;
	float crest = toonStep( w.r - 0.66 - calm ), trough = toonStep( 0.32 - calm - w.b );

	float shadow = smoothstep( 0.3, 0.7, getShadowMask() );
	float sunUp = max( uLightDir.y, 0.0 );
	vec3 down = uLight * ( 0.25 + 0.75 * sunUp ) * sqrt( sunUp ) * mix( 0.35, 1.0, shadow ) + uAmbient;
	vec3 body = silt * down;

	vec3 r = normalize( vec3( - v.x, max( v.y, 0.02 ), - v.z ) );
	vec3 mirror = skyGradient( r ) + fogGlow( r ) * 0.35;
	if ( uStorm > 0.0 ) mirror = mix( mirror, uCloudShade * 0.9, smoothstep( 0.0, 0.8, uStorm ) );
	float fresnel = 0.03 + 0.72 * pow( 1.0 - max( v.y, 0.0 ), 6.0 );
	vec3 color = mix( body, mirror, fresnel );
	color = mix( color, mirror, 0.42 * crest );
	color *= 1.0 - 0.26 * trough;

	// Sparkles where the strokes catch the sun.
	float glint = smoothstep( 0.9, 1.0, normalize( uLightDir + v ).y );
	color += uLight * 0.9 * shadow * toonStep( w.g * 0.6 + w.r * 0.5 + 0.42 * glint - 1.02 ) * step( 0.01, glint );

	// Foam: a line lapping at the shore, a broken one following it, and whitecaps in a storm.
	float foam = toonStep( 0.3 + 0.18 * sin( t * 0.7 + n1 * 18.0 ) - edge );
	foam = max( foam, toonStep( 0.08 - abs( edge - 1.25 - 0.45 * sin( t * 0.5 + n1 * 14.0 ) ) ) * step( 0.42, w.g ) * step( dist, 160.0 ) );
	foam = max( foam, toonStep( w.r - 0.78 + 0.08 * uStorm ) * uStorm );
	if ( uRain > 0.0 ) foam = max( foam, max( ripples( p * 1.3, 1.0 ), ripples( p * 2.1 + 0.5, 9.0 ) ) * uRain * 0.6 * step( dist, 45.0 ) );
	color = mix( color, vec3( 0.42, 0.38, 0.31 ) * down, foam * 0.85 );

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

export function createWater(): { mesh: THREE.Object3D; update(ctx: FrameCtx, sunDir: THREE.Vector3, sunColor: THREE.Color): void } {
  const light = { value: new THREE.Color() };
  const lightDir = { value: new THREE.Vector3(0, 1, 0) };
  const rain = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'Water',
    vertexShader,
    fragmentShader,
    lights: true,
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
