/** Forest silhouettes that close the horizon: the far banks of the Amazon 2.2 km out and a few islands. One draw call. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { G } from '../../gfx/globals';
import { skyGlsl } from './sky';
import { S } from './state';

const vertexShader = /* glsl */ `
attribute vec3 strip;	// metres along the bank, height above the water, seed
attribute vec3 shape;	// canopy height, taper at the ends, layer
varying vec3 vWorld;
varying vec3 vStrip;
varying vec3 vShape;
void main() {
	vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
	vStrip = strip;
	vShape = shape;
	gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
	#ifndef USE_REVERSED_DEPTH_BUFFER
		gl_Position.z = min( gl_Position.z, gl_Position.w * 0.999995 );
	#endif
}
`;

const fragmentShader = /* glsl */ `
${skyGlsl}
varying vec3 vWorld;
varying vec3 vStrip;
varying vec3 vShape;
uniform vec3 uLight, uLightDir, uAmbient;
uniform float uNight;

float hash11( float x ) {
	x = fract( x * 0.1031 );
	x *= x + 33.33;
	return fract( x * ( x + x ) );
}

// Rounded crowns side by side, some of them giants. Returns the canopy line and the position within a crown.
vec2 crowns( float s, float size, float seed ) {
	float x = s / size;
	float best = 0.0, inside = 0.0;
	for ( float k = - 1.0; k <= 1.0; k ++ ) {
		float id = floor( x ) + k;
		float r = hash11( id + seed ), r2 = hash11( id * 1.7 + seed + 9.0 );
		float d = ( x - id - 0.5 - 0.5 * ( r2 - 0.5 ) ) / ( 0.62 + 0.3 * r );
		float y = ( 0.45 + 0.55 * r + 0.55 * step( 0.9, r2 ) ) * sqrt( max( 1.0 - d * d, 0.0 ) );
		if ( y > best ) { best = y; inside = d; }
	}
	return vec2( best, inside );
}

void main() {
	float s = vStrip.x, y = vStrip.y, tall = vShape.x;
	float broad = textureLod( uNoise, vec2( s / 1400.0 + vStrip.z, 0.31 ), 0.0 ).r;
	float mid = textureLod( uNoise, vec2( s / 260.0 + vStrip.z, 0.67 ), 0.0 ).b;
	vec2 big = crowns( s, tall * 0.62, vStrip.z * 91.0 );
	vec2 small = crowns( s, tall * 0.23, vStrip.z * 37.0 );
	float rough = textureLod( uNoise, vec2( s / 40.0, 0.11 + vStrip.z ), 0.0 ).g;
	float line = tall * vShape.y * ( 0.34 + 0.3 * broad + 0.16 * mid + 0.3 * big.x + 0.1 * small.x + 0.07 * rough );
	float aa = max( fwidth( y ), 0.25 ) * 0.8;
	float alpha = smoothstep( line + aa, line - aa, y );
	if ( alpha < 0.01 ) discard;

	vec3 ray = vWorld - cameraPosition;
	vec3 d = normalize( ray );
	// Fake crown lighting: clumps of foliage shaded by the slope of a bumpy noise, darker towards the understorey.
	float top = smoothstep( 0.1, 1.0, y / max( line, 1.0 ) );
	vec3 right = normalize( vec3( - d.z, 0.0, d.x ) );
	vec2 q = vec2( s / ( tall * 4.6 ), y / ( tall * 3.4 ) + vStrip.z );
	vec2 to = vec2( dot( uLightDir, right ), uLightDir.y ) * 0.012;
	float clump = textureLod( uNoise, q, 0.0 ).g, fine = textureLod( uNoise, q * 3.1 + 0.2, 0.0 ).g;
	float slope = ( clump - textureLod( uNoise, q + to, 0.0 ).g ) * 2.6 + ( fine - textureLod( uNoise, q * 3.1 + 0.2 + to * 2.0, 0.0 ).g ) * 1.2;
	float facing = clamp( 0.42 - 0.45 * dot( uLightDir, d ) + slope, 0.0, 1.4 );
	vec3 green = mix( vec3( 0.013, 0.034, 0.013 ), vec3( 0.05, 0.088, 0.022 ), smoothstep( 0.3, 0.7, mid ) );
	green = mix( green, vec3( 0.075, 0.09, 0.02 ), smoothstep( 0.75, 0.95, hash11( floor( s / ( tall * 0.62 ) ) + vStrip.z * 77.0 ) ) * 0.5 );
	vec3 c = green * ( 0.35 + 0.9 * clump * fine * 1.6 ) * ( uAmbient * ( 0.25 + 0.6 * top ) + uLight * facing * ( 0.15 + 0.75 * top ) );
	// A thread of pale mud at the waterline.
	c = mix( c, vec3( 0.16, 0.11, 0.06 ) * ( uAmbient * 0.5 + uLight * 0.25 ), smoothstep( 1.6, 0.4, y ) * 0.7 );

	c = mix( c, fogHaze( d ), fogAmount( ray ) );

	// Riverside houses: sparse lamps just above the water.
	if ( uNight > 0.02 ) {
		float cell = floor( s / 47.0 ), on = hash11( cell + vStrip.z * 53.0 );
		vec2 q = vec2( s - ( cell + 0.3 + 0.4 * hash11( cell + 3.0 ) ) * 47.0, y - 3.0 - 2.5 * hash11( cell + 8.0 ) );
		float px = max( fwidth( s ), fwidth( y ) );
		float size = max( 0.9, px * 0.8 );
		float lamp = step( 0.86, on ) * exp( - dot( q, q ) / ( size * size ) );
		c += lamp * uNight * vec3( 1.7, 0.95, 0.38 ) * ( 0.7 + 0.6 * hash11( cell + 5.0 ) );
	}
	gl_FragColor = vec4( c, alpha );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

export function createFarBanks(): THREE.Mesh {
  const pos: number[] = [], strip: number[] = [], shape: number[] = [], idx: number[] = [];
  const rng = new Rng(4411);
  /** A vertical ribbon along a polyline. `tall`: canopy height; `taper`: metres over which the ends slope into the water. */
  const ribbon = (pts: [number, number][], tall: number, taper: number, layer: number) => {
    const seed = rng.next();
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let s = 0;
    const base = pos.length / 3;
    const top = tall * 1.55;
    pts.forEach(([x, z], i) => {
      if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const e = taper ? Math.min(1, s / taper, (total - s) / taper) : 1;
      const end = Math.sqrt(Math.max(0, e * (2 - e)));
      for (const y of [-2, top]) {
        pos.push(x, y, z);
        strip.push(s, y, seed);
        shape.push(tall, end, layer);
      }
      if (i) {
        const a = base + (i - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
  };

  // Hazy uplands behind, then the banks themselves: a closed ring, nearer across the lagoon to the east.
  const ring = (scale: number, tall: number, wobble: number) => {
    const p1 = rng.range(0, 6), p2 = rng.range(0, 6);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const r = scale * (2230 - 330 * Math.max(0, Math.cos(a - 0.35)) ** 3 + wobble * (Math.sin(a * 5 + p1) + 0.6 * Math.sin(a * 11 + p2)) * Math.abs(Math.sin(a / 2)));
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    ribbon(pts, tall, 0, 0);
  };
  ring(1.24, 58, 40);
  ring(1, 34, 70);

  const island = (x: number, z: number, length: number, turn: number, tall: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16 - 0.5;
      pts.push([x + Math.cos(turn) * t * length, z + Math.sin(turn) * t * length + 26 * Math.cos(t * 3)]);
    }
    ribbon(pts, tall, length * 0.2, 1);
  };
  island(-1290, -1480, 900, -0.32, 27);
  island(360, -1720, 1050, 0.06, 28);
  island(1420, -1130, 760, 0.62, 26);
  island(-560, -1250, 430, 0.1, 23);
  island(905, -905, 300, 0.4, 20);
  island(1330, 420, 560, 1.5, 24);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('strip', new THREE.Float32BufferAttribute(strip, 3));
  g.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 3));
  g.setIndex(idx);
  const material = new THREE.ShaderMaterial({
    name: 'FarBanks', vertexShader, fragmentShader, uniforms: { ...S, uTime: G.uTime, uNight: G.uNight },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'far-banks';
  mesh.frustumCulled = false;
  // First of the transparent objects: they all stand in front of it.
  mesh.renderOrder = -1000;
  mesh.raycast = () => {};
  return mesh;
}
