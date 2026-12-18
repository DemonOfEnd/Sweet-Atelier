/* Кремовые прослойки и начинка для режима разреза. */

import * as THREE from '../../../vendor/three/three.module.js';
import { sectorGeometry } from './sponge.js';

export function createFillingLayer(options) {
  const { radius, y0, height, gap, cutCenter, curveSegments, material } = options;
  const geo = sectorGeometry(radius, height, gap, cutCenter, curveSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y0;
  mesh.name = 'filling-layer';
  mesh.receiveShadow = true;
  return mesh;
}

/* Тонкая кремовая прослойка под верхним покрытием: закрывает разрез без полости */
export function createCreamLayer(options) {
  const { radius, y0, height, gap, cutCenter, curveSegments, material } = options;
  const geo = sectorGeometry(radius, height, gap, cutCenter, curveSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y0;
  mesh.name = 'cream-layer';
  mesh.receiveShadow = true;
  return mesh;
}
