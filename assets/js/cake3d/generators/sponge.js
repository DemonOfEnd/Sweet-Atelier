/* Бисквитный корж для режима разреза: настоящая секторная геометрия с крышкой и стенками. */

import * as THREE from '../../../vendor/three/three.module.js';

const HALF_PI = Math.PI / 2;

/* Сектор круга без вырезанного клина, выдавленный на высоту слоя.
   shape-углы переводятся в мировые: s = phi - π/2. */
export function sectorShape(radius, gap, cutCenter) {
  const shape = new THREE.Shape();
  const sStart = cutCenter - gap / 2 - HALF_PI;
  const sEnd = cutCenter + gap / 2 - HALF_PI;
  shape.absarc(0, 0, radius, sEnd, sStart + Math.PI * 2, false);
  shape.lineTo(0, 0);
  return shape;
}

export function sectorGeometry(radius, height, gap, cutCenter, curveSegments) {
  const geo = new THREE.ExtrudeGeometry(sectorShape(radius, gap, cutCenter), {
    depth: height,
    bevelEnabled: false,
    curveSegments: Math.max(8, Math.round((curveSegments || 40) / 2)),
    steps: 1
  });
  geo.rotateX(-HALF_PI);
  return geo;
}

export function createSpongeLayer(options) {
  const { radius, y0, height, gap, cutCenter, curveSegments, material } = options;
  const geo = sectorGeometry(radius, height, gap, cutCenter, curveSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y0;
  mesh.name = 'sponge-layer';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
