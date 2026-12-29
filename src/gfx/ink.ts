/**
 * Ink outlines drawn from the depth buffer alone, so they cost one full-screen pass whatever is on screen.
 * The alpha of the frame says how much ink a surface takes: 1 unless its material writes less (see `inkShare`).
 */
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

/**
 * Fragment code for opaque materials that take less ink; `share` is GLSL. Full lines would bury fine detail such as
 * leaves, and whatever dissolves in a screen pattern needs none at all, or every hole in it gets an outline.
 */
export const inkShare = (share: string) => `#include <dithering_fragment>\n\tgl_FragColor.a = ${share};`;

/** Blending for glows: they add light and leave the ink of whatever is behind them alone. */
export const GLARE = {
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;

/** Blending for whatever hangs in the air, premultiplied: the outlines behind it fade as much as the surface does. */
export const VEIL = {
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

/**
 * `inked()` returns the colour of a pixel with its lines drawn. Whoever includes this provides `inputBuffer`, `cameraNear` and
 * `readDepth()`, and shares the `uStep` of the InkEffect.
 */
export const INK = /* glsl */ `
      uniform vec2 uStep;
      float inkNear(vec2 uv) { return 1.0 - readDepth(uv); }
      vec3 inked(vec4 colour, vec2 uv, float depth) {
        // 1 - depth is proportional to 1 / distance, which is linear across any flat surface: its second difference
        // vanishes inside a face and jumps where something stands in front of something else.
        float c = 1.0 - depth;
        float k = 1.0 / max(c, 1e-7);
        float fade = smoothstep(-110.0, -25.0, -cameraNear * k);
        // Even beyond the fade, heal cracks where all four neighbours are closer. One miss rules that out.
        float crackAt = c * 1.03 + 1e-6;
        float first = inkNear(uv + uStep);
        if (fade == 0.0 && first < crackAt) return colour.rgb;
        vec2 q = vec2(uStep.x, -uStep.y);
        vec4 n = vec4(first, inkNear(uv - uStep), inkNear(uv + q), inkNear(uv - q));
        if (min(min(n.x, n.y), min(n.z, n.w)) >= crackAt) return min(texture2D(inputBuffer, uv + uStep).rgb, vec3(48.0));
        // Small steps get a thin line on their far side; a silhouette against something distant also gets one on its own
        // side, which doubles its weight.
        float line = max(
          smoothstep(0.02, 0.07, (max(n.x + n.y, n.z + n.w) - 2.0 * c) * k),
          smoothstep(0.3, 0.55, (2.0 * c - min(n.x + n.y, n.z + n.w)) * k));
        line *= fade;
        if (line == 0.0) return colour.rgb;
        // Both sides have a say: what this pixel shows, and the nearest thing around it.
        vec2 at = n.x > max(n.y, max(n.z, n.w)) ? uStep : n.y > max(n.z, n.w) ? -uStep : n.z > n.w ? q : -q;
        line *= min(1.0, min(colour.a, texture2D(inputBuffer, uv + at).a));
        // Blue-black on anything bright, and always darker than what it outlines, so it never glows at night.
        vec3 ink = min(vec3(0.008, 0.009, 0.018), colour.rgb * 0.4);
        return mix(colour.rgb, ink, line);
      }`;

export class InkEffect extends Effect {
  constructor() {
    super('Ink', /* glsl */ `${INK}
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = vec4(inked(inputColor, uv, depth), 1.0);
      }`, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map([['uStep', new THREE.Uniform(new THREE.Vector2())]]),
    });
  }

  /** Lines keep their weight at any resolution: two texels on a phone, more on a large monitor. */
  override setSize(width: number, height: number) {
    const texels = Math.max(1.6, height / 420);
    (this.uniforms.get('uStep')!.value as THREE.Vector2).set(texels / width, texels / height);
  }
}
