/** Tropical rain around the camera: instanced streaks and ground splashes, animated entirely in the vertex shader. */
import * as THREE from 'three';
import type { FrameCtx, Quality } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { G } from '../../gfx/globals';
import { shoreGlsl, shoreTexture } from './shore';
import { S } from './state';

const COUNTS: Record<Quality, [streaks: number, splashes: number]> = {
  low: [900, 180], medium: [1800, 360], high: [3000, 600], ultra: [4800, 900],
};

const streakVertex = /* glsl */ `
attribute vec4 seed;
uniform vec3 uEye, uFall, uFallen;
varying vec2 vQuad;
varying float vFade;
const vec3 BOX = vec3( 44.0, 26.0, 44.0 );
void main() {
	float speed = 0.85 + 0.3 * seed.w;
	vec3 p = seed.xyz * BOX + uFallen * speed;
	// Wrap the volume around a point ahead of the eye, so few drops are spent behind it.
	vec3 lo = uEye - BOX * 0.5;
	p = lo + mod( p - lo, BOX );
	vec3 toEye = p - cameraPosition;
	float dist = length( toEye );
	vFade = smoothstep( 0.6, 2.5, dist ) * smoothstep( 23.0, 13.0, dist );
	if ( vFade == 0.0 ) {
		gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
		return;
	}
	vec3 dir = normalize( uFall );
	vec3 side = normalize( cross( dir, toEye ) );
	float width = max( 0.006, dist * 0.00075 );
	float len = ( 0.55 + 0.5 * seed.w ) * ( 0.7 + 0.02 * dist );
	p += side * position.x * width + dir * position.y * len;
	vQuad = position.xy;
	gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}
`;

const streakFragment = /* glsl */ `
varying vec2 vQuad;
varying float vFade;
uniform vec3 uTint;
uniform float uAlpha;
void main() {
	float a = ( 1.0 - vQuad.x * vQuad.x ) * smoothstep( 1.0, 0.2, vQuad.y ) * smoothstep( - 1.0, - 0.5, vQuad.y );
	gl_FragColor = vec4( uTint, a * vFade * uAlpha );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const splashVertex = /* glsl */ `
attribute vec4 seed;
uniform vec3 uEye;
uniform float uTime;
varying vec2 vQuad;
varying float vAge;
varying float vFade;
varying float vRing;
${shoreGlsl}
const float SPAN = 36.0;
const float REACH = 19.0;
void main() {
	float t = uTime * ( 2.2 + seed.z ) + seed.w * 20.0;
	float cycle = floor( t );
	vAge = t - cycle;
	vec2 p = fract( seed.xy + cycle * vec2( 0.618034, 0.414214 ) ) * SPAN;
	vec2 lo = uEye.xz - SPAN * 0.5;
	p = lo + mod( p - lo, SPAN );
	// Outside the horizontal radius no ground height can bring a splash into range.
	gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
	vec2 offset = p - cameraPosition.xz;
	if ( dot( offset, offset ) > REACH * REACH ) return;
	float ground = shoreAt( p ).r;
	// A third of the drops land at sidewalk height.
	vec3 at = vec3( p.x, max( ground + ( seed.w > 0.66 ? 0.17 : 0.025 ), 0.025 ), p.y );
	float dist = distance( at, cameraPosition );
	vFade = smoothstep( 1.0, 3.0, dist ) * smoothstep( REACH, 11.0, dist );
	if ( vFade == 0.0 ) return;
	vRing = step( 0.5, seed.z );
	if ( vRing > 0.5 ) {
		at.xz += position.xy * mix( 0.04, 0.17, sqrt( vAge ) );
	} else {
		vec3 right = vec3( viewMatrix[ 0 ].x, viewMatrix[ 1 ].x, viewMatrix[ 2 ].x );
		at += right * position.x * 0.07 + vec3( 0.0, ( position.y * 0.5 + 0.5 ) * 0.13, 0.0 );
	}
	vQuad = position.xy;
	gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
}
`;

const splashFragment = /* glsl */ `
varying vec2 vQuad;
varying float vAge;
varying float vFade;
varying float vRing;
uniform vec3 uTint;
uniform float uAlpha;
void main() {
	float a;
	if ( vRing > 0.5 ) {
		a = smoothstep( 0.2, 0.0, abs( length( vQuad ) - 0.8 ) ) * 0.55;
	} else {
		// Droplets thrown out in a fan, rising and falling back.
		float side = vQuad.x * 2.0, lane = floor( side + 0.5 );
		float rise = ( 1.0 - 0.22 * lane * lane ) * 3.4 * vAge * ( 1.0 - vAge );
		vec2 q = vec2( vQuad.x - lane * 0.62 * vAge, ( vQuad.y * 0.5 + 0.5 ) - rise );
		a = smoothstep( 0.13, 0.03, length( q * vec2( 1.0, 0.6 ) ) );
	}
	if ( a == 0.0 ) discard;
	gl_FragColor = vec4( uTint, a * ( 1.0 - vAge * vAge ) * vFade * uAlpha * 1.5 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

function quads(count: number, rng: Rng): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4).map(() => rng.next());
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  return g;
}

export class Rain {
  readonly group = new THREE.Group();
  private readonly counts: [number, number];
  private readonly geometry: [THREE.InstancedBufferGeometry, THREE.InstancedBufferGeometry];
  private readonly eye = { value: new THREE.Vector3() };
  private readonly fall = { value: new THREE.Vector3(0, -13, 0) };
  /** Distance fallen so far; integrated here so that a change of wind bends the rain without making it jump. */
  private readonly fallen = { value: new THREE.Vector3() };
  private readonly tint = { value: new THREE.Color() };
  private readonly alpha = { value: 0 };

  constructor(quality: Quality) {
    const rng = new Rng(808);
    this.counts = COUNTS[quality];
    this.geometry = [quads(this.counts[0], rng), quads(this.counts[1], rng)];
    const uniforms = { uEye: this.eye, uFall: this.fall, uFallen: this.fallen, uTint: this.tint, uAlpha: this.alpha, uTime: G.uTime, uShore: { value: shoreTexture() } };
    const shared = { uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide };
    const streaks = new THREE.Mesh(this.geometry[0], new THREE.ShaderMaterial({ ...shared, name: 'RainStreaks', vertexShader: streakVertex, fragmentShader: streakFragment }));
    const splashes = new THREE.Mesh(this.geometry[1], new THREE.ShaderMaterial({ ...shared, name: 'RainSplashes', vertexShader: splashVertex, fragmentShader: splashFragment }));
    this.group.name = 'rain';
    this.group.visible = false;
    for (const m of [streaks, splashes]) {
      m.frustumCulled = false;
      m.renderOrder = 50;
      m.raycast = () => {};
      this.group.add(m);
    }
  }

  update(ctx: FrameCtx): void {
    const { rain } = ctx;
    this.group.visible = rain > 0.01;
    if (!this.group.visible) return;
    const e = ctx.camera.matrixWorld.elements;
    // Centre the volume ahead of the camera; e[8..10] points backwards.
    this.eye.value.set(e[12] - e[8] * 13, e[13] - e[9] * 6, e[14] - e[10] * 13);
    this.fall.value.set(1.2 + 5.5 * ctx.wind, -14, 0.6 + 1.4 * ctx.wind);
    this.fallen.value.addScaledVector(this.fall.value, ctx.dt);
    this.geometry[0].instanceCount = Math.ceil(this.counts[0] * Math.min(1, rain * 1.1));
    this.geometry[1].instanceCount = Math.ceil(this.counts[1] * Math.min(1, rain));
    // Drops lens the sky behind them: a touch brighter than the haze.
    this.tint.value.copy(S.fogColor.value).lerp(S.uAmbient.value, 0.25).multiplyScalar(1.25);
    this.alpha.value = 0.16 + 0.2 * rain;
  }
}
