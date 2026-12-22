/**
 * GPU texture baker. Each recipe is a GLSL function rendered once into a scratch target; a shared finishing pass
 * then derives normals and cavity occlusion from its height field and packs the result into two mipmapped textures:
 *
 *   A = sRGB albedo + alpha (height 0..1 on ground, vertex-tint mask on painted surfaces, coverage on road paint)
 *   B = tangent normal xy, roughness, ambient occlusion (or metalness when the recipe says so)
 */
import * as THREE from 'three';
import { NOISE, NOISE_TILE } from './noise';

export interface Recipe {
  /** Physical size of one tile in metres. */
  size: [number, number];
  /** Resolution on `high`. */
  px: 256 | 512 | 1024;
  /** B.a stores metalness instead of occlusion. */
  metal?: boolean;
  /** Exaggerates (or softens) the physical relief. */
  bump?: number;
  /** Cavity occlusion strength. */
  ao?: number;
  /** Defines `void surf(vec2 t, inout S s)`. */
  glsl: string;
}

export interface BakeJob {
  recipe: Recipe;
  a: { value: THREE.Texture };
  b: { value: THREE.Texture };
}

const VERT = /* glsl */ `
in vec3 position;
out vec2 vT;
void main() {
  vT = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SURF_MAIN = /* glsl */ `
void main() {
  S s = S(vec3(0.5), 0.0, 0.8, 1.0, 1.0);
  surf(vT, s);
  oA = vec4(clamp(s.c, 0.0, 1.0), clamp(s.a, 0.0, 1.0));
  oH = vec4(s.h, clamp(s.r, 0.0, 1.0), clamp(s.m, 0.0, 1.0), 0.0);
}
`;

const FINISH = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vT;
uniform sampler2D uA, uH;
uniform vec4 uF; // texel size in metres (xy), bump, cavity strength
uniform float uMetal;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
ivec2 sz;
ivec2 p0;
float H(ivec2 o) { return texelFetch(uH, (p0 + o + sz) % sz, 0).x; }
void main() {
  sz = textureSize(uH, 0);
  p0 = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uA, p0, 0), m = texelFetch(uH, p0, 0);
  float l = H(ivec2(-1, 0)), r = H(ivec2(1, 0)), d = H(ivec2(0, -1)), u = H(ivec2(0, 1));
  float ld = H(ivec2(-1, -1)), rd = H(ivec2(1, -1)), lu = H(ivec2(-1, 1)), ru = H(ivec2(1, 1));
  vec2 g = vec2((r - l) * 2.0 + rd - ld + ru - lu, (u - d) * 2.0 + lu - ld + ru - rd) / (8.0 * uF.xy);
  vec3 n = normalize(vec3(-g * uF.z, 1.0));
  float occ = 0.0;
  int k = max(1, sz.x / 256);
  for (int i = 0; i < 16; i++) {
    float t = float(i) * 2.399963;
    vec2 o = vec2(cos(t), sin(t)) * float(k) * (1.0 + 0.45 * float(i));
    float dist = length(o * uF.xy);
    occ += clamp((H(ivec2(round(o))) - m.x) / dist, 0.0, 1.5);
  }
  float ao = 1.0 / (1.0 + uF.w * occ * 0.22);
  oA = vec4(a.rgb * mix(1.0, ao, 0.55), a.a);
  oB = vec4(n.xy * 0.5 + 0.5, m.y, uMetal > 0.5 ? m.z : ao * m.z);
}
`;

export class Baker {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  private finish = this.raw(FINISH, { uA: { value: null }, uH: { value: null }, uF: { value: new THREE.Vector4() }, uMetal: { value: 0 } });

  /** @param scale resolution multiplier relative to the `high` preset. */
  constructor(private renderer: THREE.WebGLRenderer, private scale: number, private anisotropy: number) {}

  private raw(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
  }

  private target(px: number, mips: boolean, typeB: THREE.TextureDataType, srgb = true) {
    const rt = new THREE.WebGLRenderTarget(px, px, { count: 2, depthBuffer: false });
    for (const t of rt.textures) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = mips;
      t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
      t.magFilter = mips ? THREE.LinearFilter : THREE.NearestFilter;
      t.anisotropy = mips ? this.anisotropy : 1;
    }
    if (srgb) rt.textures[0].colorSpace = THREE.SRGBColorSpace;
    rt.textures[1].type = typeB;
    return rt;
  }

  private draw(m: THREE.Material, rt: THREE.WebGLRenderTarget) {
    for (const o of this.scene.children) o.visible = (o as THREE.Mesh).material === m;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.cam);
  }

  private run(mats: THREE.Material[], body: () => void) {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const face = r.getActiveCubeFace();
    const level = r.getActiveMipmapLevel();
    for (const m of mats) {
      const mesh = new THREE.Mesh(this.tri, m);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    // Kick off every compilation before the first draw blocks on one: drivers build them in parallel.
    r.compile(this.scene, this.cam);
    body();
    this.scene.clear();
    r.setRenderTarget(prev, face, level);
  }

  /** The shared utility noise (see NOISE_TILE). */
  noise(px = 256): THREE.Texture {
    const m = this.raw(NOISE + NOISE_TILE, {});
    const rt = this.target(px, true, THREE.UnsignedByteType, false);
    this.run([m], () => this.draw(m, rt));
    m.dispose();
    rt.textures[0].anisotropy = 1;
    return rt.textures[0];
  }

  bake(jobs: BakeJob[]) {
    if (!jobs.length) return;
    const mats = jobs.map(({ recipe }) => this.raw(NOISE + recipe.glsl + SURF_MAIN, { uM: { value: new THREE.Vector2(...recipe.size) } }));
    const scratch = new Map<number, THREE.WebGLRenderTarget>();
    this.run([...mats, this.finish], () => {
      jobs.forEach(({ recipe, a, b }, i) => {
        const px = Math.max(64, Math.round(recipe.px * this.scale));
        let tmp = scratch.get(px);
        if (!tmp) scratch.set(px, (tmp = this.target(px, false, THREE.HalfFloatType)));
        this.draw(mats[i], tmp);
        const u = this.finish.uniforms;
        u.uA.value = tmp.textures[0];
        u.uH.value = tmp.textures[1];
        u.uF.value.set(recipe.size[0] / px, recipe.size[1] / px, recipe.bump ?? 1, recipe.ao ?? 1);
        u.uMetal.value = recipe.metal ? 1 : 0;
        const out = this.target(px, true, THREE.UnsignedByteType);
        this.draw(this.finish, out);
        for (const old of [a.value, b.value]) (old?.renderTarget ?? old)?.dispose();
        a.value = out.textures[0];
        b.value = out.textures[1];
      });
    });
    for (const m of mats) m.dispose();
    for (const t of scratch.values()) t.dispose();
  }
}
