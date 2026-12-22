import * as THREE from 'three';
import { Batcher } from '../src/gfx/batcher';
import { harness } from './harness';

harness((h) => {
  const b = new Batcher();
  b.at(-6, 0, 0, 0.4).box('plaster', 0, 0, 0, 3, 3, 3, { color: 0xe8b04a }).gable('roofTile', 0, 3, 0, 3, 1.2, 3, { end: 'plaster', endColor: 0xe8b04a });
  b.at(-1.5, 0, 0).box('brick', 0, 0, 0, 2.6, 2.4, 2.6).hip('zinc', 0, 2.4, 0, 2.6, 1, 2.6);
  b.at(2.2, 0, 0).cyl('metalPaint', 0, 0, 0, 0.8, 0.5, 2, 16, { color: 0x3377cc }).sphere('plastic', 0, 2.6, 0, 0.6, 0.6, 0.6, 16, { color: 0xff5555 });
  b.at(5, 0, 0).tube('metal', [0, 0, 0], [1, 3, 1], 0.1, 8).lathe('metalPaint', 0, 0, 0, [[0, 0], [0.7, 0], [0.8, 0.8], [0.3, 1.2], [0, 1.3]], 16, { color: 0x44aa66 });
  b.at(0, 0, 4).poly('grass', [[-3, -1], [3, -1], [3, 1], [-3, 1]], 0.05).walls('concrete', [[-3, -1], [3, -1], [3, 1], [-3, 1]], 0, 0.3);
  b.at(5.5, 0, 4).add('carPaint', new THREE.TorusKnotGeometry(0.5, 0.16, 64, 10), new THREE.Matrix4().makeTranslation(0, 1, 0), { color: 0xffaa00 });
  h.scene.add(b.build());
}, { ground: true });
