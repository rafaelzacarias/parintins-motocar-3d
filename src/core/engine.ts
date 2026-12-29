/** Renderer, post-processing chain, quality tiers and dynamic resolution. */
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { RenderItem } from 'three/src/renderers/webgl/WebGLRenderLists.js';
import '../gfx/fog';
import { INK, InkEffect } from '../gfx/ink';
import { SlicedMesh } from '../gfx/slices';
import '../gfx/toon';
import type { Quality } from './contracts';
import { clamp, damp } from './math';
import { isPhone } from './pace';

/** Final look: exposure trim, contrast curve, split-toned saturation, vignette, film grain. Runs after tone mapping. */
class GradeEffect extends Effect {
  constructor() {
    super('Grade', /* glsl */ `
      uniform float uNightMix; uniform float uFlash; uniform vec3 uFlashColor; uniform float uTimeSeed; uniform float uFocus;
      float gradeHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Teal-ish shadows, warm highlights, and a saturation push that spares skin tones and already vivid colours.
        vec3 shadow = mix(vec3(0.97, 1.0, 1.03), vec3(0.92, 0.97, 1.1), uNightMix);
        vec3 high = vec3(1.035, 1.0, 0.955);
        c *= mix(shadow, high, smoothstep(0.08, 0.75, l));
        float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        c = mix(vec3(l), c, 1.0 + 0.1 * (1.0 - smoothstep(0.25, 0.85, sat)));
        // Lift the deepest shadows a touch so shaded facades keep their paint.
        c = c + 0.055 * (1.0 - smoothstep(0.0, 0.34, l)) * c / max(l, 0.04) * 0.6;
        vec2 q = (uv - 0.5) * vec2(1.0, 0.86);
        float v = dot(q, q);
        c *= 1.0 - (0.62 + 0.9 * uFocus) * v * smoothstep(0.02, 0.5, v + 0.12);
        c += uFlashColor * uFlash;
        c += (gradeHash(uv * 913.0 + uTimeSeed) - 0.5) * 0.008;
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }`, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, THREE.Uniform>([
        ['uNightMix', new THREE.Uniform(0)], ['uFlash', new THREE.Uniform(0)], ['uFlashColor', new THREE.Uniform(new THREE.Color(1, 1, 1))],
        ['uTimeSeed', new THREE.Uniform(0)], ['uFocus', new THREE.Uniform(0)],
      ]),
    });
  }
}

/** Drops NaN, infinite and negative values: one such pixel would be smeared over the whole screen by the bloom pyramid. */
const SAFE = /* glsl */ `vec3 safe(vec3 c) { return mix(vec3(0.0), min(c, vec3(48.0)), greaterThanEqual(c, vec3(0.0))); }`;

class SafeEffect extends Effect {
  constructor() {
    super('Safe', /* glsl */ `
      ${SAFE}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){ outputColor = vec4(safe(inputColor.rgb), inputColor.a); }`,
      { blendFunction: BlendFunction.SRC });
  }
}

/** What glows. The bloom reads the raw scene: broken pixels have to stop here, and the ink has to cut into bright surfaces. */
const GLOW = /* glsl */ `
uniform mediump sampler2D inputBuffer;
uniform highp sampler2D depthBuffer;
uniform float threshold, smoothing, cameraNear;
varying vec2 vUv;
${SAFE}
float readDepth(vec2 uv) { return texture2D(depthBuffer, uv).r; }
${INK}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec4 seen = texture2D(inputBuffer, vUv);
  seen.rgb = safe(seen.rgb);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  // Few pixels get past this point, and ink never makes one brighter.
  if (luma(seen.rgb) <= threshold) return;
  vec3 c = inked(seen, vUv, readDepth(vUv));
  gl_FragColor.rgb = c * smoothstep(threshold, threshold + smoothing, luma(c));
}`;

/** Radial speed blur plus a touch of chromatic fringing. Its pass is disabled below cruising speed. */
class SpeedEffect extends Effect {
  constructor() {
    super('Speed', /* glsl */ `
      uniform float uAmount;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 d = uv - vec2(0.5, 0.46);
        float r = smoothstep(0.16, 0.8, length(d * vec2(1.25, 1.0)));
        if (r == 0.0) { outputColor = inputColor; return; }
        vec2 s = d * uAmount * r * 0.085;
        vec3 c = inputColor.rgb;
        for (int i = 1; i < 7; i++) c += texture2D(inputBuffer, uv - s * (float(i) / 6.0)).rgb;
        c /= 7.0;
        c.r = mix(c.r, texture2D(inputBuffer, uv - s * 0.35).r, 0.35);
        c.b = mix(c.b, texture2D(inputBuffer, uv + s * 0.25).b, 0.35);
        outputColor = vec4(c, inputColor.a);
      }`, { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['uAmount', new THREE.Uniform(0)]]) });
  }
}

interface Tier {
  maxRatio: number;
  smaa: SMAAPreset;
  lamps: number;
}

/** Pixels of a picture for keeps: Full HD, however little the game can afford from one frame to the next. */
const PICTURE = 1920 * 1080;

// With the 12 cm near plane these depth bands end at about 16 and 60 metres.
// Fill depth around the vehicle first, without a shader switch for every object.
const depthBand = (z: number) => z < 0.985 ? 0 : z < 0.996 ? 1 : 2;
function frontToBack(a: RenderItem, b: RenderItem) {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder ||
    depthBand(a.z) - depthBand(b.z) || a.material.id - b.material.id ||
    a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
}

export const TIERS: Record<Quality, Tier> = {
  low: { maxRatio: 1, smaa: SMAAPreset.LOW, lamps: 0 },
  medium: { maxRatio: 1.5, smaa: SMAAPreset.LOW, lamps: 2 },
  high: { maxRatio: 1.75, smaa: SMAAPreset.MEDIUM, lamps: 4 },
  ultra: { maxRatio: 2, smaa: SMAAPreset.HIGH, lamps: 6 },
};

export function detectQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
  if (isPhone()) return /apple (m\d|gpu)|adreno.*(7[3-9]\d|8\d\d)|xclipse/.test(name) ? 'medium' : 'low';
  if (/rtx|radeon rx [67-9]\d{3}|rx 9\d{3}|apple m[1-9]|geforce gtx 1[06]|arc/.test(name)) return 'high';
  if (/intel|uhd|iris|vega|radeon\(tm\) graphics|mx\d{3}/.test(name)) return 'medium';
  return 'high';
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.12, 4200);
  readonly quality: Quality;
  /** The scene as lit, with its depth. Everything after it is finished colour, for which eight bits are enough. */
  private readonly view = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
  private readonly picture = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false });
  private readonly blurred = this.picture.clone();
  /** Ink, bloom, tone mapping and grading in one pass. */
  private readonly finish: EffectPass;
  private readonly speedPass: EffectPass;
  private readonly smooth: EffectPass;
  private readonly grade = new GradeEffect();
  private readonly speed = new SpeedEffect();
  private readonly bloom: BloomEffect;
  private ratio: number;
  private maxRatio: number;
  private acc = 0;
  private frames = 0;
  private cool = 2;
  private slow = 0;
  /** The picture on screen no longer fits the window. */
  stale = true;
  /** Milliseconds between pictures as planned by the pacer, 0 when there is no plan. */
  pace = 0;
  /** This pace is slower than what the game asks for at full tilt, so meeting it says nothing about spare power. */
  easy = false;
  /** Fixed scale for deterministic screenshots. */
  adaptive = true;
  fps = 60;
  speedAmount = 0;

  constructor(host: HTMLElement, quality: Quality | 'auto') {
    this.renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false });
    const r = this.renderer;
    SlicedMesh.enable(r);
    r.setOpaqueSort(frontToBack);
    host.appendChild(r.domElement);
    this.quality = quality === 'auto' ? detectQuality(r.getContext()) : quality;
    const t = TIERS[this.quality];
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;

    this.maxRatio = Math.min(devicePixelRatio || 1, t.maxRatio);
    this.ratio = this.maxRatio;
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.72, levels: this.quality === 'low' ? 5 : 7 });
    const ink = new InkEffect();
    const glow = this.bloom.luminanceMaterial;
    glow.fragmentShader = GLOW;
    Object.assign(glow.uniforms, { uStep: ink.uniforms.get('uStep'), cameraNear: { value: this.camera.near }, depthBuffer: { value: this.view.depthTexture } });
    this.finish = new EffectPass(this.camera, new SafeEffect(), ink, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), this.grade);
    this.speedPass = new EffectPass(this.camera, this.speed);
    this.speedPass.enabled = false;
    this.smooth = new EffectPass(this.camera, new SMAAEffect({ preset: t.smaa }));
    this.smooth.renderToScreen = true;
    for (const p of this.passes) p.initialize(r, false, THREE.HalfFloatType);
    this.finish.setDepthTexture(this.view.depthTexture!);
    // Glows are smooth and need no alpha: half the bytes will do.
    if (r.extensions.has('EXT_color_buffer_float')) {
      const { renderTarget } = this.bloom.luminancePass as unknown as { renderTarget: THREE.WebGLRenderTarget };
      const mips = this.bloom.mipmapBlurPass as unknown as Record<'downsamplingMipmaps' | 'upsamplingMipmaps', THREE.WebGLRenderTarget[]>;
      for (const { texture } of [renderTarget, ...mips.downsamplingMipmaps, ...mips.upsamplingMipmaps]) Object.assign(texture, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type });
    }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private get passes() {
    return [this.finish, this.speedPass, this.smooth];
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    const { width, height } = this.renderer.domElement;
    // The speed blur needs a second picture, which weak machines never allocate.
    for (const b of [this.view, this.picture, ...(this.quality === 'low' ? [] : [this.blurred])]) b.setSize(width, height);
    for (const p of this.passes) p.setSize(width, height);
    this.stale = true;
  }

  /**
   * Compiles every shader and uploads every texture behind the loading screen. Left for later, each one would freeze the
   * picture the first time it comes into view.
   */
  async preload(): Promise<void> {
    const r = this.renderer;
    // A shader is built for the kind of buffer it draws to: compiled for the canvas, none of these would ever be used.
    r.setRenderTarget(this.view);
    const shaders = r.compileAsync(this.scene, this.camera);
    r.setRenderTarget(null);
    const found = new Set<THREE.Texture>();
    const look = (v: unknown) => {
      const t = v as THREE.Texture | null | undefined;
      if (t?.isTexture && !t.isRenderTargetTexture) found.add(t);
    };
    this.scene.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
        Object.values(m).forEach(look);
        for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) look(u.value);
      }
    });
    for (const t of found) r.initTexture(t);
    await shaders;
    this.speedPass.enabled = this.quality !== 'low';
    this.draw(1 / 60);
  }

  /** Overall brightness trim on top of the atmosphere's suggestion. */
  exposureScale = 1;
  set exposure(v: number) {
    this.renderer.toneMappingExposure = v * this.exposureScale;
  }

  setLook(o: { night: number; flash?: number; flashColor?: THREE.Color; focus?: number }) {
    const u = this.grade.uniforms;
    u.get('uNightMix')!.value = o.night;
    u.get('uFlash')!.value = o.flash ?? 0;
    if (o.flashColor) (u.get('uFlashColor')!.value as THREE.Color).copy(o.flashColor);
    u.get('uFocus')!.value = o.focus ?? 0;
    this.bloom.intensity = 0.7 + o.night * 0.12;
  }

  /** Hopelessly slow: the lowest resolution does not help either. */
  get struggling() {
    return this.slow > 3;
  }

  /** Scales the render resolution to hold the frame budget. */
  private adapt(dt: number) {
    this.acc += dt;
    this.frames++;
    if (this.acc < 0.75) return;
    const ms = (this.acc / this.frames) * 1000;
    this.fps = 1000 / ms;
    this.acc = this.frames = 0;
    if (!this.adaptive || document.hidden) return;
    this.cool -= 0.75;
    if (this.cool > 0) return;
    const min = this.maxRatio * 0.55;
    // No need to beat 60 pictures a second, however fast the screen.
    const goal = Math.max(1000 / 60, this.pace), late = ms > goal + 4.3;
    let next = this.ratio;
    this.slow = late && this.ratio < min * 1.02 ? this.slow + 1 : 0;
    if (late) next = Math.max(min, this.ratio * clamp((goal * 1.02) / ms, 0.8, 0.94));
    else if (ms < goal * 1.044 && !this.easy && this.ratio < this.maxRatio) next = Math.min(this.maxRatio, this.ratio * 1.05);
    if (Math.abs(next - this.ratio) > 0.01) {
      // Growing back is slow and shrinking is fast, otherwise it oscillates.
      this.cool = next > this.ratio ? 4 : 1;
      this.ratio = next;
      this.resize();
    }
  }

  /** Changes the plan; frames timed under the old one no longer count. */
  plan(pace: number, easy: boolean) {
    if (pace === this.pace && easy === this.easy) return;
    this.pace = pace;
    this.easy = easy;
    this.acc = this.frames = 0;
  }

  render(dt: number) {
    this.adapt(dt);
    this.renderer.info.reset();
    const amount = this.speed.uniforms.get('uAmount')!;
    amount.value = damp(amount.value, this.speedAmount, 6, dt);
    this.speedPass.enabled = this.quality !== 'low' && amount.value > 0.02;
    this.grade.uniforms.get('uTimeSeed')!.value = (this.grade.uniforms.get('uTimeSeed')!.value + dt * 7.13) % 10;
    this.draw(dt);
    this.stale = false;
  }

  /** What is on screen as a JPEG, drawn once more and as sharp as the screen at its best, or sharper. Null if none came out. */
  snap(): Promise<Blob | null> {
    const { ratio } = this;
    this.ratio = Math.max(this.maxRatio, Math.sqrt(PICTURE / (innerWidth * innerHeight)));
    this.resize();
    this.draw(0);
    // The canvas is copied here and now, before it shrinks back; only the packing takes its time.
    const picture = new Promise<Blob | null>((done) => this.renderer.domElement.toBlob(done, 'image/jpeg', 0.92));
    this.ratio = ratio;
    this.resize();
    // One slow frame says nothing about the machine.
    this.cool = Math.max(this.cool, 1);
    return picture;
  }

  /** Every target is cleared before it is drawn to, which spares the tile memory of a phone from loading its old content. */
  private draw(dt: number) {
    const r = this.renderer;
    r.setRenderTarget(this.view);
    r.render(this.scene, this.camera);
    this.finish.render(r, this.view, this.picture, dt);
    if (this.speedPass.enabled) this.speedPass.render(r, this.picture, this.blurred, dt);
    this.smooth.render(r, this.speedPass.enabled ? this.blurred : this.picture, null, dt);
  }
}
