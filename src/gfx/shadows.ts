/**
 * Nearly everything that casts a shadow stands still, yet a shadow map is drawn from scratch every frame. This keeps the city
 * in a map of its own, drawn again only when somebody says so. Each frame starts from a copy of it and adds what moves.
 */
import * as THREE from 'three';

type Draw = THREE.WebGLShadowMap['render'];

export class ShadowLayers {
  /** The light turned or its framing moved: the city has to be drawn again. */
  stale = true;
  private city: THREE.WebGLRenderTarget | null = null;
  private live: THREE.WebGLRenderTarget | null = null;
  /** Never added to the scene: they only hand the renderer a list of what to draw. */
  private readonly standing = new THREE.Scene();
  private readonly moving = new THREE.Scene();
  private readonly draw: Draw;

  /** @param still children of the scene that do not move; every other child is redrawn each frame. */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly light: THREE.DirectionalLight, scene: THREE.Scene, still: THREE.Object3D[]) {
    const { shadowMap } = renderer;
    this.draw = shadowMap.render;
    this.standing.children = still;
    const set = new Set(still);
    shadowMap.render = (lights, root, camera) => {
      if (root !== scene || !shadowMap.autoUpdate) return this.draw.call(shadowMap, lights, root, camera);
      const { children } = this.moving;
      children.length = 0;
      for (const o of scene.children) if (!set.has(o)) children.push(o);
      this.render(lights, camera);
    };
  }

  private render(lights: THREE.Light[], camera: THREE.Camera) {
    const { renderer } = this, { shadowMap } = renderer, shadow = this.light.shadow;
    // Maps are created by the renderer when it finds none.
    if (this.stale || !this.city) {
      shadow.map = this.city;
      this.draw.call(shadowMap, lights, this.standing, camera);
      this.city = shadow.map as THREE.WebGLRenderTarget | null;
      this.stale = false;
    }
    shadow.map = this.live;
    // Drawing a shadow map begins by clearing it: this one is cleared to the city instead.
    const { clear } = renderer;
    renderer.clear = () => this.copy();
    try {
      this.draw.call(shadowMap, lights, this.moving, camera);
    } finally {
      renderer.clear = clear;
    }
    this.live = shadow.map as THREE.WebGLRenderTarget | null;
  }

  /** Copies the depth of the city into the map being drawn. */
  private copy() {
    const { renderer, city } = this, gl = renderer.getContext() as WebGL2RenderingContext;
    const buffer = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    const { width, height } = city!;
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(city!));
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(renderer.getRenderTarget() as THREE.WebGLRenderTarget));
  }
}
