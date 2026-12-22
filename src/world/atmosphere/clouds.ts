/**
 * A panorama of volumetric Amazonian cumulus, ray marched once at start-up.
 *
 * Every cloud is a cluster of blobs displaced by billowy 3D noise and drawn as a quad in (azimuth, elevation)
 * space, far to near. Instead of a lit colour the panorama stores how much light each point receives from five
 * directions, so the sky shader can relight the same clouds for any sun or moon with two texture fetches.
 *
 *   A: light from the right, from above, from the viewer, coverage
 *   B: light from the left, from behind, distance / 45 km, coverage     (rgb premultiplied and square-root encoded)
 */
import * as THREE from 'three';
import type { Quality } from '../../core/contracts';
import { lerp, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { withTarget } from './bake';

/** Elevation covered by the panorama, radians. */
export const CLOUD_EL = (52 * Math.PI) / 180;

/** Shared by the bake and the sky: elevation 0..1 to texture v, spending more rows near the horizon. */
export const cloudMapGlsl = /* glsl */ `
#define CLOUD_EL ${CLOUD_EL.toFixed(6)}
float cloudV( float el ) {
	return ( - 0.6 + sqrt( 0.36 + 1.6 * clamp( el / CLOUD_EL, 0.0, 1.0 ) ) ) / 0.8;
}
`;

const NOISE = 48;

/** Tiling 3D noise. r, g, b: rounded bumps with 4, 9 and 16 cells per side; a: soft gradient fbm. */
function noiseVolume(): THREE.Data3DTexture {
  const n = NOISE;
  const data = new Uint8Array(n * n * n * 4);
  const rng = new Rng(77);
  [4, 9, 16].forEach((cells, channel) => {
    const pts = new Float32Array(cells ** 3 * 3).map(() => rng.next());
    const s = cells / n;
    let o = channel;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
      const px = x * s, py = y * s, pz = z * s;
      const cx = px | 0, cy = py | 0, cz = pz | 0;
      const fx = px - cx, fy = py - cy, fz = pz - cz;
      let best = 1;
      // Own cell first; neighbours whose nearest face is already farther than the best point are skipped.
      for (let c = 0; c < 3; c++) {
        const k = c === 2 ? -1 : c;
        const gz = k < 0 ? fz : k ? 1 - fz : 0;
        if (gz * gz >= best) continue;
        const wz = (cz + k + cells) % cells;
        for (let e = 0; e < 3; e++) {
          const j = e === 2 ? -1 : e;
          const gy = j < 0 ? fy : j ? 1 - fy : 0;
          if (gz * gz + gy * gy >= best) continue;
          const row = (wz * cells + ((cy + j + cells) % cells)) * cells;
          for (let g = 0; g < 3; g++) {
            const i = g === 2 ? -1 : g;
            const q = (row + ((cx + i + cells) % cells)) * 3;
            const dx = i + pts[q] - fx, dy = j + pts[q + 1] - fy, dz = k + pts[q + 2] - fz;
            const d = dx * dx + dy * dy + dz * dz;
            if (d < best) best = d;
          }
        }
      }
      data[o] = 255 * (1 - best);
    }
  });
  const soft = new Float32Array(n * n * n);
  for (let oct = 0, cells = 4, amp = 0.55; oct < 3; oct++, cells *= 2, amp *= 0.5) {
    const lattice = new Float32Array(cells ** 3).map(() => rng.next());
    const s = cells / n;
    const fade = (t: number) => t * t * (3 - 2 * t);
    let o = 0;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o++) {
      const px = x * s, py = y * s, pz = z * s;
      const x0 = px | 0, y0 = py | 0, z0 = pz | 0;
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells, z1 = (z0 + 1) % cells;
      const fx = fade(px - x0), fy = fade(py - y0), fz = fade(pz - z0);
      const at = (i: number, j: number, k: number) => lattice[(k * cells + j) * cells + i];
      soft[o] += amp * lerp(
        lerp(lerp(at(x0, y0, z0), at(x1, y0, z0), fx), lerp(at(x0, y1, z0), at(x1, y1, z0), fx), fy),
        lerp(lerp(at(x0, y0, z1), at(x1, y0, z1), fx), lerp(at(x0, y1, z1), at(x1, y1, z1), fx), fy), fz);
    }
  }
  for (let i = 0; i < soft.length; i++) data[i * 4 + 3] = 255 * Math.min(1, soft[i]);
  const tex = new THREE.Data3DTexture(data, n, n, n);
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const MAX_BLOBS = 20;
/** How far the billows can push the hull outwards, in units of the billow scale. */
const REACH = 0.62;

interface Cloud {
  /** Azimuth of the centre in radians: 0 = east, a quarter turn = south. */
  az: number;
  /** Kilometres. */
  dist: number;
  base: number;
  /** Size of the billows, km. */
  scale: number;
  /** x right, y above ground, z towards the viewer, radius; km. */
  blobs: THREE.Vector4[];
}

/** Towering cumulus congestus: a wide skirt, a leaning stack of turrets and a crisp crown. */
function tower(rng: Rng, deg: number, dist: number, radius: number, height: number, anvil = 0, detail = 5): Cloud {
  const base = rng.range(1, 1.25);
  const blobs: THREE.Vector4[] = [];
  const add = (x: number, y: number, z: number, r: number) => blobs.push(new THREE.Vector4(x, base + y, z, r));
  const lean = rng.range(-0.3, 0.3) * radius;
  const skirt = detail;
  for (let i = 0; i < skirt; i++) {
    const r = radius * rng.range(0.3, 0.46);
    add(radius * lerp(-1.05, 1.05, (i + rng.range(0.2, 0.8)) / skirt), r * rng.range(0.35, 0.8), radius * rng.range(-0.3, 0.45), r);
  }
  const stack = detail;
  for (let i = 0; i < stack; i++) {
    const t = (i + 0.4) / stack;
    const r = radius * lerp(0.64, 0.42, t) * rng.range(0.9, 1.12);
    add(lean * t + radius * rng.range(-0.24, 0.24), t * height * 0.88, radius * rng.range(-0.2, 0.25), r);
  }
  for (const s of [-1, 1]) {
    const r = radius * rng.range(0.24, 0.34);
    add(s * radius * rng.range(0.4, 0.62) + lean * 0.4, height * rng.range(0.28, 0.6), radius * rng.range(-0.1, 0.35), r);
    add(s * radius * rng.range(0.3, 0.5) + lean * 0.7, height * rng.range(0.55, 0.8), radius * rng.range(-0.1, 0.3), r * 0.85);
  }
  const crown = 2;
  for (let i = 0; i < crown; i++) {
    const r = radius * rng.range(0.24, 0.34);
    add(lean + radius * rng.range(-0.3, 0.3), height - r * rng.range(0.9, 1.5), radius * rng.range(-0.1, 0.2), r);
  }
  for (let i = 0; i < anvil; i++) {
    const step = 1 + (i >> 1);
    add(lean + (i % 2 ? 1 : -1) * radius * 0.4 * step, height - radius * (0.36 - 0.05 * step), radius * rng.range(-0.1, 0.1), radius * (0.38 - 0.06 * step));
  }
  return { az: (deg * Math.PI) / 180, dist, base, scale: Math.max(0.55, radius / 3.4), blobs };
}

function puff(rng: Rng, deg: number, dist: number, size: number): Cloud {
  const base = rng.range(1.05, 1.35);
  const n = rng.int(5, 8);
  const blobs: THREE.Vector4[] = [];
  for (let i = 0; i < n; i++) {
    const t = lerp(-1, 1, (i + rng.range(0.2, 0.8)) / n);
    const r = size * lerp(0.5, 0.24, Math.abs(t)) * rng.range(0.8, 1.2);
    blobs.push(new THREE.Vector4(t * size * 1.25, base + r * rng.range(0.3, 0.9), size * rng.range(-0.4, 0.4), r));
  }
  return { az: (deg * Math.PI) / 180, dist, base, scale: size * 0.42, blobs };
}

/** The sun sets at 210 degrees and rises at 330; both corridors stay open so the disc and its glitter are visible. */
function cloudscape(): Cloud[] {
  const rng = new Rng(20260626);
  const list: Cloud[] = [
    tower(rng, 239, 23, 4.1, 9.2, 4),
    tower(rng, 184, 20, 3.1, 5.4),
    tower(rng, 266, 27, 3.4, 7.2),
    tower(rng, 291, 19, 2.5, 4.6),
    tower(rng, 309, 25, 3.9, 8.6, 3),
    tower(rng, 350, 20, 3.0, 6.4),
    tower(rng, 14, 25, 4.3, 9.0, 4),
    tower(rng, 47, 18, 2.6, 5.0),
    tower(rng, 80, 24, 3.8, 7.8),
    tower(rng, 113, 19, 2.8, 5.8),
    tower(rng, 147, 26, 4.2, 8.4, 3),
  ];
  const inCorridor = (deg: number) => Math.min(Math.abs(deg - 210), Math.abs(deg - 330)) < 13;
  // A broken wall of distant cumulus along the whole horizon.
  for (let i = 0; i < 46; i++) {
    const deg = (i + rng.range(-0.35, 0.35)) * (360 / 46);
    const low = inCorridor((deg + 360) % 360);
    list.push(tower(rng, deg, rng.range(30, 42), rng.range(1.7, 3.1), low ? rng.range(1, 1.7) : rng.range(1.7, 4.4), 0, 3));
  }
  // Fair-weather puffs drifting closer to the city.
  for (let i = 0; i < 44; i++) {
    const deg = rng.range(0, 360);
    if (inCorridor(deg)) continue;
    list.push(puff(rng, deg, rng.range(4.5, 12), rng.range(0.45, 1.05)));
  }
  return list.sort((a, b) => b.dist - a.dist);
}

const vertexShader = /* glsl */ `
uniform vec4 uRect;
out vec2 vUv;
void main() {
	vUv = mix( uRect.xy, uRect.zw, position.xy );
	gl_Position = vec4( vUv * 2.0 - 1.0, 0.0, 1.0 );
}
`;

const fragmentShader = /* glsl */ `
precision highp float;
precision highp sampler3D;
#define TAU 6.2831853
#define CLOUD_EL ${CLOUD_EL.toFixed(6)}
#define REACH ${REACH}
in vec2 vUv;
layout( location = 0 ) out vec4 outA;
layout( location = 1 ) out vec4 outB;
uniform sampler3D uVolume;
uniform vec4 uBlobs[ ${MAX_BLOBS} ];
uniform int uCount;
uniform vec4 uCloud;	// azimuth, distance, base, billow scale
uniform vec3 uSeed;

// Signed distance to the smooth union of the blobs, positive inside.
float hull( vec3 p ) {
	float d = - 1e3, k = 0.5 * uCloud.w;
	for ( int i = 0; i < uCount; i ++ ) {
		float q = uBlobs[ i ].w - length( p - uBlobs[ i ].xyz );
		float h = max( k - abs( d - q ), 0.0 ) / k;
		d = max( d, q ) + h * h * k * 0.25;
	}
	return d;
}

// Roundness of the billows at p: high on the bumps, low in the creases.
vec2 billows( vec3 p, bool fine ) {
	vec3 q = p / ( 4.6 * uCloud.w ) + uSeed;
	vec4 n = textureLod( uVolume, q, 0.0 );
	float b = n.r * 0.52 + n.g * 0.27 + n.a * 0.21;
	if ( fine ) {
		vec4 m = textureLod( uVolume, q * 3.3 + 0.37, 0.0 );
		b += ( m.r - 0.55 ) * 0.17 + ( m.g - 0.55 ) * 0.1;
	}
	return vec2( b, n.a );
}

float density( vec3 p, float d, bool fine ) {
	float s = uCloud.w, amp = REACH * s;
	if ( d < - amp ) return 0.0;
	float ragged = 0.0;
	if ( d < amp * 1.5 ) {
		vec2 b = billows( p, fine );
		d += ( b.x - 0.56 ) * 2.3 * amp;
		ragged = b.y - 0.4;
	}
	// Flat condensation level, frayed by the slower noise.
	d = min( d, ( p.y - uCloud.z - ragged * 0.5 * s ) * 0.9 );
	return clamp( d / ( 0.17 * s ), 0.0, 1.0 );
}

float light( vec3 p, vec3 dir ) {
	float s = uCloud.w;
	vec3 a = p + dir * 0.11 * s, b = p + dir * 0.36 * s, c = p + dir * 0.95 * s, d = p + dir * 2.4 * s;
	float depth = 0.16 * density( a, hull( a ), true ) + 0.36 * density( b, hull( b ), true )
		+ 0.85 * density( c, hull( c ), false ) + 1.7 * density( d, hull( d ), false );
	// Single scattering plus a slow second term standing in for the light that bounces around inside.
	return 0.72 * exp( - 3.0 * depth ) + 0.28 * exp( - 0.42 * depth );
}

void main() {
	float az = vUv.x * TAU - uCloud.x;
	float el = CLOUD_EL * vUv.y * ( 0.6 + 0.4 * vUv.y );
	vec3 rd = vec3( cos( el ) * sin( az ), sin( el ), - cos( el ) * cos( az ) );
	vec3 ro = vec3( 0.0, 0.0, uCloud.y );
	float s = uCloud.w;

	// Stretch of the ray that can touch the cluster.
	float t = 1e3, end = 0.0;
	for ( int i = 0; i < uCount; i ++ ) {
		vec3 oc = ro - uBlobs[ i ].xyz;
		float r = uBlobs[ i ].w + REACH * s, b = dot( oc, rd ), disc = b * b - dot( oc, oc ) + r * r;
		if ( disc > 0.0 ) {
			disc = sqrt( disc );
			t = min( t, - b - disc );
			end = max( end, - b + disc );
		}
	}
	if ( t > end ) discard;

	float through = 1.0, far = 0.0, dt = 0.13 * s;
	for ( int i = 0; i < 64; i ++ ) {
		if ( t > end || through < 0.03 ) break;
		vec3 p = ro + rd * t;
		float d = hull( p );
		if ( d < - REACH * s ) {
			t += max( - d - REACH * s, dt );
			continue;
		}
		float a = 1.0 - exp( - density( p, d, true ) * 1.15 );
		far += through * a * t;
		through *= 1.0 - a;
		t += a > 0.0 ? dt : dt * 0.7;
	}
	float alpha = 1.0 - through;
	if ( alpha < 0.006 ) discard;

	// These clouds turn opaque within a few hundred metres: lighting the mean visible depth is enough.
	vec3 p = ro + rd * ( far / alpha );
	float relief = mix( 0.62, 1.0, smoothstep( 0.38, 0.72, billows( p, true ).x ) );
	vec3 near = relief * vec3( light( p, normalize( vec3( 1.0, 0.3, 0.2 ) ) ), light( p, vec3( 0.0, 1.0, 0.0 ) ), light( p, normalize( vec3( 0.0, 0.35, 1.0 ) ) ) );
	vec2 back = vec2( relief * light( p, normalize( vec3( - 1.0, 0.3, 0.2 ) ) ), light( p, normalize( vec3( 0.0, 0.25, - 1.0 ) ) ) );
	// No silver lining along the flat bases.
	back.y *= mix( 0.12, 1.0, smoothstep( 0.05, 0.9 * s, p.y - uCloud.z ) );
	outA = vec4( sqrt( near * alpha ), alpha );
	outB = vec4( sqrt( back * alpha ), sqrt( far / 45.0 ), alpha );
}
`;

export interface CloudMaps {
  a: THREE.Texture;
  b: THREE.Texture;
}

/** Bakes the panorama, smaller on weak machines. */
export function bakeClouds(renderer: THREE.WebGLRenderer, quality: Quality, width?: number): CloudMaps {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  const w = width ?? (software ? 1536 : quality === 'low' ? 2048 : quality === 'medium' ? 3072 : 4096);
  const h = w / 8;
  const target = new THREE.WebGLRenderTarget(w, h, {
    count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping,
  });
  const volume = noiseVolume();
  const uniforms = {
    uVolume: { value: volume },
    uBlobs: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4()) },
    uCount: { value: 0 },
    uCloud: { value: new THREE.Vector4() },
    uSeed: { value: new THREE.Vector3() },
    uRect: { value: new THREE.Vector4() },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;

  const toV = (el: number) => (-0.6 + Math.sqrt(0.36 + 1.6 * Math.min(1, Math.max(0, el / CLOUD_EL)))) / 0.8;
  withTarget(renderer, target, (render) => {
    cloudscape().forEach((c, i) => {
      const reach = c.scale * REACH;
      let left = 0, right = 0, top = 0;
      c.blobs.forEach((b, k) => {
        uniforms.uBlobs.value[k].copy(b);
        const d = c.dist - b.z;
        left = Math.min(left, Math.atan2(b.x - b.w - reach, d));
        right = Math.max(right, Math.atan2(b.x + b.w + reach, d));
        top = Math.max(top, Math.atan2(b.y + b.w + reach, d - b.w));
      });
      uniforms.uCount.value = c.blobs.length;
      uniforms.uCloud.value.set(c.az, c.dist, c.base, c.scale);
      uniforms.uSeed.value.set((i * 0.377) % 1, (i * 0.619) % 1, (i * 0.217) % 1);
      const bottom = Math.atan2(c.base, c.dist + 4 * c.scale);
      for (const turn of [-1, 0, 1]) {
        const u0 = (c.az + left) / TAU + turn, u1 = (c.az + right) / TAU + turn;
        if (u1 <= 0 || u0 >= 1) continue;
        uniforms.uRect.value.set(u0, toV(bottom), u1, toV(top));
        uniforms.uCloud.value.x = c.az + turn * TAU;
        material.uniformsNeedUpdate = true;
        render(mesh);
      }
    });
  });
  quad.dispose();
  material.dispose();
  volume.dispose();
  return { a: target.textures[0], b: target.textures[1] };
}
