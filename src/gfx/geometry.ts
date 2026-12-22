/** Packs hand-written vertices into compact GPU buffers: 24 bytes per vertex, 32 with UVs. */
import * as THREE from 'three';

/** Growable buffers as the batchers fill them. Colours are linear, 16 bits per channel. */
export interface VertexSoup {
  nv: number;
  ni: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  col: Uint16Array;
  idx: Uint32Array;
}

export interface SoupPart {
  soup: VertexSoup;
  /** Multiplies the vertex colours. */
  tint?: readonly [number, number, number] | null;
}

/** Nothing reads static geometry again once the GPU has it, and after a lost context the player has to reload. */
function release(this: THREE.BufferAttribute) {
  (this as { array: unknown }).array = null;
}

export function packGeometry(parts: readonly SoupPart[], withUv: boolean): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { soup } of parts) {
    nv += soup.nv;
    ni += soup.ni;
  }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint16Array(nv * 4), uv = withUv ? new Float32Array(nv * 2) : null;
  const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let v = 0, k = 0;
  for (const { soup, tint } of parts) {
    pos.set(soup.pos.subarray(0, soup.nv * 3), v * 3);
    uv?.set(soup.uv.subarray(0, soup.nv * 2), v * 2);
    for (let i = 0; i < soup.nv; i++) {
      const o = (v + i) * 4;
      for (let c = 0; c < 3; c++) {
        nor[o + c] = Math.round(soup.nor[i * 3 + c] * 127);
        col[o + c] = soup.col[i * 4 + c] * (tint ? tint[c] : 1);
      }
      col[o + 3] = soup.col[i * 4 + 3];
    }
    for (let i = 0; i < soup.ni; i++) idx[k++] = soup.idx[i] + v;
    v += soup.nv;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  for (const a of [...Object.values(g.attributes), g.index!]) (a as THREE.BufferAttribute).onUpload(release);
  return g;
}
