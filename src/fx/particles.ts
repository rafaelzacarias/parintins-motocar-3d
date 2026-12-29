/** One pooled, instanced draw call for every particle. Motion is solved in closed form in the vertex shader. */
import * as THREE from 'three';
import { VEIL } from '../gfx/ink';
import { toonGlsl } from '../gfx/toon';
import { CLOCK, type FxUniforms, InstanceRing, fxMaterial, fxMesh, spriteGeometry, trackViewport } from './shared';
import { SPAWN, STYLE, type StyleName, createStyleTexture } from './styles';

const STRIDE = 20;

export class Particles {
  readonly mesh: THREE.Mesh;
  /** Ground height under the current emission. */
  ground = 0;
  /** Size and life multipliers of the current emission. */
  scale = 1;
  lifeScale = 1;
  /** Seconds before the next particles appear. */
  delay = 0;
  private ring: InstanceRing;
  private now = 0;
  private until = 0;
  private color = new THREE.Color();
  private alpha = 1;

  constructor(capacity: number, atlas: THREE.DataArrayTexture, u: FxUniforms) {
    this.ring = new InstanceRing(capacity, STRIDE);
    const g = spriteGeometry();
    g.setAttribute('aPos', this.ring.attribute(4, 0));
    g.setAttribute('aVel', this.ring.attribute(4, 4));
    g.setAttribute('aTint', this.ring.attribute(4, 8));
    g.setAttribute('aForm', this.ring.attribute(4, 12));
    g.setAttribute('aMeta', this.ring.attribute(4, 16));
    g.instanceCount = 0;
    const material = fxMaterial({
      name: 'fx-particles',
      uniforms: { ...u, uAtlas: { value: atlas }, uStyles: { value: createStyleTexture() } },
      vertex: VERTEX,
      fragment: FRAGMENT,
      lights: true,
      // Sprites are 64 or 128 texels wide: the level that leaves about 20 of them.
      defines: { CLOCK: CLOCK.toFixed(1), CLOUD_LOD: Math.log2(atlas.image.width / 20).toFixed(2) },
    });
    material.setValues(VEIL);
    this.mesh = fxMesh('fx-particles', g, material, 20);
    this.mesh.onBeforeRender = trackViewport(u);
  }

  /** Sets the colour (sRGB hex) and opacity of the next particles; `vary` randomises brightness. */
  ink(hex: number, alpha = 1, vary = 0): void {
    this.color.setHex(hex);
    if (vary > 0) this.color.multiplyScalar(1 + (Math.random() * 2 - 1) * vary);
    this.alpha = alpha;
  }

  add(style: StyleName, x: number, y: number, z: number, vx: number, vy: number, vz: number, k = 1): void {
    const id = STYLE[style];
    const s = SPAWN[id];
    const life = (s.life[0] + (s.life[1] - s.life[0]) * Math.random()) * this.lifeScale;
    const size = (s.size[0] + (s.size[1] - s.size[0]) * Math.random()) * this.scale * k;
    const d = this.ring.data;
    let o = this.ring.next() * STRIDE;
    d[o++] = x;
    d[o++] = y;
    d[o++] = z;
    d[o++] = (this.now + this.delay) % CLOCK;
    d[o++] = vx;
    d[o++] = vy;
    d[o++] = vz;
    d[o++] = life;
    d[o++] = this.color.r;
    d[o++] = this.color.g;
    d[o++] = this.color.b;
    d[o++] = this.alpha;
    d[o++] = size;
    d[o++] = size * s.grow;
    d[o++] = Math.random() * 6.2832;
    d[o++] = s.spin * (0.6 + Math.random() * 0.8) * (Math.random() < 0.5 ? -1 : 1);
    d[o++] = id;
    d[o++] = Math.random() * 0.999;
    d[o++] = this.ground;
    d[o] = 0;
    this.until = Math.max(this.until, this.now + this.delay + life);
  }

  update(time: number): void {
    this.now = time;
    const alive = time < this.until;
    if (!alive && this.ring.used > 0) this.ring.reset();
    this.ring.commit();
    this.mesh.visible = alive;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.ring.used;
  }

  clear(): void {
    this.until = 0;
    this.ring.reset();
    this.mesh.visible = false;
  }
}

const VERTEX = /* glsl */ `
in vec4 aPos;   // spawn point, birth
in vec4 aVel;   // velocity, life
in vec4 aTint;  // linear rgb, opacity
in vec4 aForm;  // start size, end size, roll, spin
in vec4 aMeta;  // style, seed, ground height
uniform highp sampler2D uStyles;

out vec2 vUv;
out vec4 vPos;          // view-space position, height above the ground
flat out vec4 vTint;    // rgb, opacity
flat out vec4 vShade;   // rgb at the low end of the ramp, atlas layer
flat out vec3 vRight, vUp;
flat out vec4 vLook;    // additive, glow, gloss (or core whiteness), wrap
flat out vec4 vBody;    // erosion threshold, heat, soften, glassy
flat out vec4 vCoin;    // is coin, cos, sin, ground softness

const float PI = 3.14159265;
vec4 row(int i) { return texelFetch(uStyles, ivec2(i, int(aMeta.x + 0.5)), 0); }

void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float age = mod(uClock - aPos.w + CLOCK, CLOCK);
  float life = aVel.w;
  if (age >= life) return;

  vec4 kind = row(0), phys = row(1), env = row(2), drift = row(3), look = row(4), body = row(5), shade = row(6), extra = row(7);
  int orient = int(kind.z), hit = int(kind.w);
  float t = age / life, seed = aMeta.y, ground = aMeta.z;
  float gravity = phys.x, drag = max(phys.y, 0.05);
  float size = mix(aForm.x, aForm.y, 1.0 - pow(1.0 - t, env.w));
  float turn = age;     // seconds of free rotation
  float rest = 0.0;     // seconds since it came to lie on the ground
  vec3 p = aPos.xyz, v = aVel.xyz;

  if (hit == 1) {
    float y = max(p.y - ground - size, 0.0), left = age, keep = 1.0;
    turn = 0.0;
    for (int i = 0; i < 6; i++) {
      float fall = (v.y + sqrt(v.y * v.y + 2.0 * gravity * y)) / gravity;
      if (left < fall || i == 5) {
        float s = min(left, fall);
        p.xz += v.xz * s;
        y = max(y + v.y * s - 0.5 * gravity * s * s, 0.0);
        v.y -= gravity * s;
        turn += s * keep;
        if (i == 5) rest = left;
        break;
      }
      p.xz += v.xz * fall;
      v.xz *= 0.62;
      turn += fall * keep;
      keep *= 0.55;
      v.y = (gravity * fall - v.y) * phys.z;
      y = 0.0;
      left -= fall;
    }
    p.y = ground + size + y;
  } else {
    vec3 drop = uWindVec * drift.z - vec3(0.0, gravity / drag, 0.0);
    vec3 excess = v - drop;
    float s = age;
    if (hit == 2) {
      // Newton from the far side of the root: the fall is concave, so it converges monotonically.
      float h = max(p.y - ground - 0.02, 0.0), land = (h + excess.y / drag) / -drop.y;
      for (int i = 0; i < 5; i++) {
        float e = exp(-drag * land);
        land -= (h + drop.y * land + excess.y * (1.0 - e) / drag) / min(drop.y + excess.y * e, -0.05);
      }
      land = max(land, 0.0);
      if (age > land) { rest = age - land; s = land; }
    }
    float e = exp(-drag * s);
    p += drop * s + excess * (1.0 - e) / drag;
    v = drop + excess * e;
    turn = s;
    float loose = min(s * 2.5, 1.0);
    p += drift.x * loose * vec3(sin(s * drift.y + seed * 41.0), 0.35 * sin(s * drift.y * 1.7 + seed * 23.0), cos(s * drift.y * 1.23 + seed * 57.0));
    if (hit == 2) p.y = rest > 0.0 ? ground + 0.02 : max(p.y, ground + 0.02);
  }

  vec3 toCam = cameraPosition - p;
  float dist = max(length(toCam), 1e-3);
  toCam /= dist;
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float roll = aForm.z + aForm.w * turn;
  float cr = cos(roll), sr = sin(roll);
  // Clouds may drift through the chase camera: cap what one can cover on screen, and drop it before the lens.
  if (abs(body.z) > 0.5 && orient == 0) size = min(size, dist * 0.27);
  float layer = kind.x + floor(seed * kind.y);
  float opacity = aTint.a * smoothstep(0.0, max(env.x, 1e-4), t);
  vec2 extent = vec2(size);
  vec3 right, up;
  float bias = 0.0;
  bool splatted = rest > 0.0 && extra.x >= 0.0;

  if (orient == 3 || splatted) {
    right = vec3(cr, 0.0, -sr);
    up = vec3(sr, 0.0, cr);
    p.y = ground + 0.035;
    bias = 0.06 + dist * 0.012;
    if (splatted) {
      layer = extra.x;
      extent *= extra.y * (0.55 + 0.45 * smoothstep(0.0, 0.09, rest));
    }
  } else if (orient == 1) {
    float speed = length(v);
    up = speed > 0.01 ? v / speed : vec3(0.0, 1.0, 0.0);
    right = cross(up, toCam);
    float l = length(right);
    right = l > 0.03 ? right / l : camRight;
    extent.y += speed * phys.w;
    float thin = max(extent.x, fxPixel(dist) * 0.8);
    opacity *= extent.x / thin;
    extent.x = thin;
  } else if (orient == 2) {
    float yaw = aForm.z + turn * aForm.w * 0.21;
    float swing = sin(turn * max(drift.y, 1.0) * 1.3 + seed * 41.0);
    // Rocking styles swing about a pose that shows their face to the camera.
    yaw = mix(yaw, atan(toCam.x, toCam.z) + swing * 0.75 + seed - 0.5, extra.z);
    float flip = mix(roll, 0.45 + 0.7 * sin(turn * max(drift.y, 1.0) * 0.9 + seed * 23.0), extra.z);
    float lie = floor(flip / PI) * PI + PI * 0.5;
    flip = mix(flip, lie, smoothstep(0.0, 0.14, rest));
    vec3 ahead = vec3(sin(yaw), 0.0, cos(yaw));
    right = vec3(cos(yaw), 0.0, -sin(yaw));
    up = vec3(0.0, cos(flip), 0.0) + ahead * sin(flip);
    float hang = extra.z * (swing * 0.55 + (seed - 0.5) * 1.6);
    vec3 level = right;
    right = level * cos(hang) - up * sin(hang);
    up = up * cos(hang) + level * sin(hang);
    if (hit != 0) p.y = max(p.y, ground + 0.02 + abs(cos(flip)) * size * 0.8);
  } else if (orient == 4) {
    up = vec3(0.0, 1.0, 0.0);
    right = normalize(cross(up, toCam) + camRight * 1e-3);
    extent.y *= sin(PI * pow(t, 0.62)) * 0.85;
    p.y += extent.y * 0.96;
  } else if (orient == 5) {
    up = normalize(vec3(sin(seed * 40.0) * 0.28, 1.0, cos(seed * 57.0) * 0.28));
    right = normalize(cross(up, toCam) + camRight * 1e-3);
  } else {
    right = camRight * cr + camUp * sr;
    up = camUp * cr - camRight * sr;
    // Flashes shine over what they touch instead of being sliced by the ground.
    if (look.w < 0.0) bias = size;
  }

  // Pop styles overshoot in and shrink away; the rest fade.
  float grown = min(age / 0.2, 1.0) - 1.0;
  float bounceIn = 1.0 + grown * grown * (2.7 * grown + 1.7);
  float shrink = 1.0 - smoothstep(env.y, 1.0, t);
  extent *= mix(1.0, bounceIn * (env.z > 0.9 ? shrink : 1.0), min(env.z * 2.0, 1.0));
  opacity *= env.z > 0.9 ? min(shrink * 4.0, 1.0) : shrink;
  opacity *= smoothstep(0.35, 1.9, dist - size * 0.6);
  if (opacity < 0.01) return;

  vec3 world = p + right * (position.x * extent.x) + up * (position.y * extent.y);
  gl_Position = fxProject(world, bias);

  float flicker = 0.5 + 0.5 * sin(age * 31.0 + seed * 97.0) * sin(age * 17.0 + seed * 53.0);
  mat3 toView = mat3(viewMatrix);
  vUv = position.xy;
  vPos = vec4((viewMatrix * vec4(world, 1.0)).xyz, world.y - ground);
  vRight = toView * right;
  vUp = toView * up;
  vTint = vec4(aTint.rgb, opacity);
  vShade = vec4(shade.rgb * mix(vec3(1.0), aTint.rgb, shade.a), layer);
  vLook = vec4(look.x, look.y * mix(1.0, 2.2 * flicker * flicker, extra.w), look.zw);
  vBody = vec4(body.x * t * 1.05, body.y * (1.0 - smoothstep(0.05, 0.6, t)), body.zw);
  vCoin = vec4(orient == 5 ? 1.0 : 0.0, cr, sr, bias > 0.0 ? 0.0 : drift.w);
}
`;

const FRAGMENT = /* glsl */ `
${toonGlsl}
uniform mediump sampler2DArray uAtlas;
in vec2 vUv;
in vec4 vPos;
flat in vec4 vTint, vShade;
flat in vec3 vRight, vUp;
flat in vec4 vLook, vBody, vCoin;

/** Comic-book fire: white-gold core, orange body, deep red fringe. */
vec3 fire(float k) {
  vec3 c = mix(vec3(0.22, 0.012, 0.004), vec3(1.5, 0.2, 0.012), toonStep(k - 0.24));
  c = mix(c, vec3(2.7, 0.92, 0.05), toonStep(k - 0.54));
  return mix(c, vec3(3.8, 2.7, 0.75), toonStep(k - 0.9));
}

void main() {
  vec2 uv = vUv;
  float edge = 1.0, onRim = 0.0;
  if (vCoin.x > 0.5) {
    // A real disc with thickness: intersect the sprite plane with the visible face, the rest is rim.
    float wide = max(abs(vCoin.y), 0.03);
    float side = 0.15 * abs(vCoin.z);
    float shift = side * sign(vCoin.y * vCoin.z);
    float half_ = sqrt(max(0.0, 0.7 - uv.y * uv.y));
    float reach = half_ * wide + side - abs(uv.x);
    edge = smoothstep(0.0, max(fwidth(reach), 1e-4) * 1.5, reach) * step(uv.y * uv.y, 0.7);
    uv = vec2((uv.x - shift) / wide, uv.y) / 0.8367;
    onRim = step(0.985, length(uv));
    uv.x *= sign(vCoin.y);
    uv = mix(uv, vec2(0.0, 0.86), onRim);
  }
  bool cloud = vBody.z < 0.0;
  vec3 at = vec3(uv * 0.5 + 0.5, vShade.w);
  float lod = log2(max(max(fwidth(at.x), fwidth(at.y)) * float(textureSize(uAtlas, 0).x), 1e-4));
  // Clouds are cut out of a blurred level, where only the large lobes are left.
  vec4 tx = textureLod(uAtlas, at, cloud ? max(lod, CLOUD_LOD) : lod);

  float shape = tx.a;
  if (cloud) shape = toonStep(mix(tx.a, tx.b, 0.4) - 0.27 - 0.5 * vBody.x);
  else {
    if (vCoin.x > 0.5) shape = edge;
    else if (vBody.z < 1.0) {
      float w = max(fwidth(tx.a) * 0.8, 0.004);
      shape = mix(smoothstep(0.5 - w, 0.5 + w, tx.a), tx.a, vBody.z);
    }
    // At zero erosion the entire density range passes, including empty texels.
    if (vBody.x > 0.0) shape *= smoothstep(vBody.x - 0.03, vBody.x + 0.26, tx.b + 0.03);
  }
  float cover = shape * vTint.a;
  if (vCoin.w > 0.0) cover *= smoothstep(-0.02, vCoin.w, vPos.w);
  if (cover < 0.004) discard;

  float dist = length(vPos.xyz);
  vec3 eye = -vPos.xyz / dist;
  vec3 n = vec3(tx.rg * 2.0 - 1.0, 0.0);
  n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
  vec3 face = cross(vRight, vUp);
  vec3 right = vRight;
  if (vCoin.x > 0.5) {
    vec3 across = vRight * vCoin.y - face * vCoin.z;
    face = (face * vCoin.y + vRight * vCoin.z) * sign(vCoin.y);
    float rimSide = -sign(vCoin.z);
    vec3 rim = across * rimSide * sqrt(max(0.0, 1.0 - vUv.y * vUv.y / 0.7)) + vUp * vUv.y;
    right = across * sign(vCoin.y);
    face = mix(face, rim * sign(dot(rim, eye) + 1e-4), onRim);
    n = mix(n, vec3(0.0, 0.0, 1.0), onRim);
  } else if (dot(face, eye) < 0.0) {
    face = -face;
  }
  n = normalize(right * n.x + vUp * n.y + face * max(n.z, 0.05));

  // A cloud has a bright side and a shaded one, nothing else.
  float day = cloud ? toonStep(dot(n, fxSun().direction) - 0.12) : 0.0;
  vec3 albedo = mix(vShade.rgb, vTint.rgb, cloud ? 0.45 + 0.55 * day : tx.b);
  if (onRim > 0.5) albedo = mix(vShade.rgb, vTint.rgb, 0.45 + 0.4 * step(0.5, fract(vUv.y * 9.0)));
  vec3 color;
  float add = vLook.x;
  if (vLook.w < 0.0) {
    // Light: white-hot core falling to the edge colour. Kept near 1 so the hue survives tone mapping.
    color = fxVivid(albedo * vLook.y + vec3(1.0, 0.95, 0.85) * vLook.z * tx.b * tx.b * tx.b, 1.35);
  } else {
    FxLamp sun = fxSun();
    float facing = dot(n, sun.direction);
    float diffuse = cloud ? 0.7 : fxSat((facing + vLook.w) / (1.0 + vLook.w));
    // Thin things glow when the sun is behind them.
    float behind = pow(fxSat(dot(-eye, sun.direction)), 4.0) * vLook.w * (1.0 - 0.6 * tx.b);
    vec3 light = (sun.color * (diffuse + behind) + fxSky(n)) * 0.3183;
    color = albedo * light;
    if (vLook.z > 0.0) {
      float shine = pow(fxSat(dot(n, normalize(sun.direction + eye + 1e-4))), 48.0);
      vec3 mirror = fxSky(reflect(-eye, n)) * 0.3183;
      float rim = pow(1.0 - fxSat(dot(n, eye)), 3.0);
      color += mix(vec3(1.0), albedo * 2.2, vCoin.x) * vLook.z * (sun.color * shine * 0.35 + mirror * (0.05 + 0.3 * rim + 0.22 * vCoin.x));
    }
    color += albedo * vLook.y * (1.0 + 1.2 * uNight);
    if (vBody.y > 0.0) {
      float k = vBody.y * (0.3 + 1.05 * tx.b) + 0.25 * vBody.y * n.z;
      float burn = smoothstep(0.1, 0.34, k);
      color = mix(color, fxVivid(fire(k), 0.8), burn);
      add = burn * 0.35;
    }
    cover *= mix(1.0, 0.3 + 0.7 * pow(1.0 - fxSat(dot(n, eye)), 1.4), vBody.w);
  }
  gl_FragColor = fxOut(color, cover, add, dist);
}
`;
