/** Textures painted on a 2D canvas. */
import type * as THREE from 'three';

/**
 * Throws the canvas away once the GPU has its copy: the signs of the city alone would keep over 100 MB alive.
 * Only for pictures that are finished. After a lost context the player has to reload, so nothing asks for them again.
 */
export function releaseCanvas(t: THREE.CanvasTexture): void {
  t.onUpdate = () => {
    t.onUpdate = null;
    const canvas = t.image as HTMLCanvasElement;
    canvas.width = canvas.height = 0;
  };
}
