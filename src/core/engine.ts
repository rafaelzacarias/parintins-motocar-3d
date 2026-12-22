/** Renderer, post-processing chain, quality tiers and dynamic resolution. */
import {
  BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode,
} from 'postprocessing';
import * as THREE from 'three';
import '../gfx/fog';
import { InkEffect } from '../gfx/ink';
import '../gfx/toon';
import type { Quality } from './contracts';
import { clamp, damp } from './math';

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

/** One NaN or infinite pixel would be smeared over the whole screen by the bloom pyramid: stop it here. */
class SafeEffect extends Effect {
  constructor() {
    super('Safe', /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        outputColor = vec4(mix(vec3(0.0), min(inputColor.rgb, vec3(48.0)), greaterThanEqual(inputColor.rgb, vec3(0.0))), inputColor.a);
      }`, { blendFunction: BlendFunction.SRC });
  }
}

/** Radial speed blur plus a touch of chromatic fringing. Its pass is disabled below cruising speed. */
class SpeedEffect extends Effect {
  constructor() {
    super('Speed', /* glsl */ `
      uniform float uAmount;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 d = uv - vec2(0.5, 0.46);
        float r = smoothstep(0.16, 0.8, length(d * vec2(1.25, 1.0)));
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
  smaa: SMAAPreset | null;
  bloom: boolean;
  lamps: number;
}

export const TIERS: Record<Quality, Tier> = {
  low: { maxRatio: 1, smaa: SMAAPreset.LOW, bloom: true, lamps: 0 },
  medium: { maxRatio: 1.5, smaa: SMAAPreset.LOW, bloom: true, lamps: 2 },
  high: { maxRatio: 1.75, smaa: SMAAPreset.MEDIUM, bloom: true, lamps: 4 },
  ultra: { maxRatio: 2, smaa: SMAAPreset.HIGH, bloom: true, lamps: 6 },
};

export function detectQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  const mobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 2 && /mac/i.test(navigator.platform));
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
  if (mobile) return /apple (m\d|gpu)|adreno.*(7[3-9]\d|8\d\d)|xclipse/.test(name) ? 'medium' : 'low';
  if (/rtx|radeon rx [67-9]\d{3}|rx 9\d{3}|apple m[1-9]|geforce gtx 1[06]|arc/.test(name)) return 'high';
  if (/intel|uhd|iris|vega|radeon\(tm\) graphics|mx\d{3}/.test(name)) return 'medium';
  return 'high';
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.12, 4200);
  readonly quality: Quality;
  private composer: EffectComposer;
  private grade = new GradeEffect();
  private speed = new SpeedEffect();
  private speedPass: EffectPass;
  private tone: ToneMappingEffect;
  private bloom: BloomEffect;
  private ratio: number;
  private maxRatio: number;
  private acc = 0;
  private frames = 0;
  private cool = 2;
  /** Fixed scale for deterministic screenshots. */
  adaptive = true;
  fps = 60;
  speedAmount = 0;

  constructor(host: HTMLElement, quality: Quality | 'auto') {
    this.renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false });
    const r = this.renderer;
    host.appendChild(r.domElement);
    this.quality = quality === 'auto' ? detectQuality(r.getContext()) : quality;
    const t = TIERS[this.quality];
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;

    this.maxRatio = Math.min(devicePixelRatio || 1, t.maxRatio);
    this.ratio = this.maxRatio;
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(this.camera, new SafeEffect(), new InkEffect()));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.72, levels: this.quality === 'low' ? 5 : 7 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(this.camera, this.bloom, this.tone, this.grade));
    this.speedPass = new EffectPass(this.camera, this.speed);
    this.speedPass.enabled = false;
    if (t.smaa !== null) {
      // The composer draws its last pass to the screen, so one that gets switched off must never come last.
      this.composer.addPass(this.speedPass);
      this.composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: t.smaa })));
    }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  /**
   * Compiles every shader and uploads every texture behind the loading screen. Left for later, each one would freeze the
   * picture the first time it comes into view.
   */
  async preload(): Promise<void> {
    const r = this.renderer;
    // A shader is built for the kind of buffer it draws to: compiled for the canvas, none of these would ever be used.
    r.setRenderTarget(this.composer.inputBuffer);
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
    this.composer.render(1 / 60);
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
    let next = this.ratio;
    if (ms > 21) next = Math.max(min, this.ratio * clamp(17 / ms, 0.8, 0.94));
    else if (ms < 17.4 && this.ratio < this.maxRatio) next = Math.min(this.maxRatio, this.ratio * 1.05);
    if (Math.abs(next - this.ratio) > 0.01) {
      // Growing back is slow and shrinking is fast, otherwise it oscillates.
      this.cool = next > this.ratio ? 4 : 1;
      this.ratio = next;
      this.resize();
    }
  }

  render(dt: number) {
    this.adapt(dt);
    this.renderer.info.reset();
    const amount = this.speed.uniforms.get('uAmount')!;
    amount.value = damp(amount.value, this.speedAmount, 6, dt);
    this.speedPass.enabled = this.quality !== 'low' && amount.value > 0.02;
    this.grade.uniforms.get('uTimeSeed')!.value = (this.grade.uniforms.get('uTimeSeed')!.value + dt * 7.13) % 10;
    this.composer.render(dt);
  }
}
