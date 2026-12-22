/** One-off GPU baking: tiling noise and a tiny fullscreen-pass helper. */
import * as THREE from 'three';

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const clearColor = new THREE.Color();

/** A triangle that covers the viewport; positions are already clip-space. */
export function screenTriangle(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

export const screenVertex = /* glsl */ `
out vec2 vUv;
void main() {
	vUv = position.xy * 0.5 + 0.5;
	gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

/** Clears `target` to transparent black, runs `draw` on it, then restores the renderer. */
export function withTarget(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, draw: (render: (mesh: THREE.Object3D) => void) => void) {
  const previous = renderer.getRenderTarget();
  const { autoClear } = renderer;
  const shadows = renderer.shadowMap.autoUpdate;
  const clearAlpha = renderer.getClearAlpha();
  renderer.getClearColor(clearColor);
  renderer.autoClear = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  draw((mesh) => renderer.render(mesh, camera));
  renderer.setRenderTarget(previous);
  renderer.setClearColor(clearColor, clearAlpha);
  renderer.autoClear = autoClear;
  renderer.shadowMap.autoUpdate = shadows;
}

function bakeTile(renderer: THREE.WebGLRenderer, size: number, type: THREE.TextureDataType, fragmentShader: string): THREE.Texture {
  const target = new THREE.WebGLRenderTarget(size, size, {
    type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
  });
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: screenVertex, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const mesh = new THREE.Mesh(screenTriangle(), material);
  mesh.frustumCulled = false;
  withTarget(renderer, target, (render) => render(mesh));
  mesh.geometry.dispose();
  material.dispose();
  return target.texture;
}

const tileable = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;

float hash( ivec2 p, int seed ) {
	uvec2 q = uvec2( p + seed * 57 ) * uvec2( 1597334673u, 3812015801u );
	uint n = ( q.x ^ q.y ) * 1597334673u;
	return float( n >> 8 ) / 16777215.0;
}

ivec2 wrap( ivec2 p, int n ) {
	return ( p % n + n ) % n;
}

float valueNoise( vec2 p, int n, int seed ) {
	ivec2 i = ivec2( floor( p ) );
	vec2 f = fract( p );
	f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
	return mix(
		mix( hash( wrap( i, n ), seed ), hash( wrap( i + ivec2( 1, 0 ), n ), seed ), f.x ),
		mix( hash( wrap( i + ivec2( 0, 1 ), n ), seed ), hash( wrap( i + ivec2( 1 ), n ), seed ), f.x ), f.y );
}

float fbm( vec2 uv, int n, int octaves, int seed ) {
	float sum = 0.0, amp = 0.5, total = 0.0;
	for ( int o = 0; o < octaves; o ++ ) {
		sum += amp * valueNoise( uv * float( n ), n, seed + o );
		total += amp;
		amp *= 0.5;
		n *= 2;
	}
	return sum / total;
}

// 1 at a cell's feature point, falling to 0: round bumps with sharp creases.
float bumps( vec2 uv, int n, int seed ) {
	vec2 p = uv * float( n );
	ivec2 i = ivec2( floor( p ) );
	float d = 9.0;
	for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		ivec2 c = i + ivec2( x, y );
		ivec2 w = wrap( c, n );
		vec2 q = vec2( c ) + vec2( hash( w, seed ), hash( w, seed + 31 ) ) - p;
		d = min( d, dot( q, q ) );
	}
	return 1.0 - min( d, 1.0 );
}
`;

/** r, b: independent fbm; g: cauliflower bumps; a: white noise. */
const noiseFragment = /* glsl */ `
${tileable}
void main() {
	float b = bumps( vUv, 9, 5 ) * 0.55 + bumps( vUv, 21, 6 ) * 0.3 + bumps( vUv, 47, 7 ) * 0.15;
	outColor = vec4(
		smoothstep( 0.18, 0.82, fbm( vUv, 5, 7, 1 ) ), b, smoothstep( 0.18, 0.82, fbm( vUv, 7, 6, 60 ) ),
		hash( ivec2( gl_FragCoord.xy ), 3 ) );
}
`;

export const bakeNoise = (r: THREE.WebGLRenderer) => bakeTile(r, 512, THREE.UnsignedByteType, noiseFragment);
