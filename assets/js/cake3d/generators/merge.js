/* Простое объединение неиндексированных геометрий (position/normal/uv). */

import * as THREE from '../../../vendor/three/three.module.js';

export function mergeGeometries(list) {
  const parts = list.filter(Boolean).map((geo) => (geo.index ? geo.toNonIndexed() : geo));
  let vertexCount = 0;
  let hasUv = true;
  parts.forEach((geo) => {
    vertexCount += geo.attributes.position.count;
    if (!geo.attributes.uv) hasUv = false;
  });
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = hasUv ? new Float32Array(vertexCount * 2) : null;
  let offset = 0;
  parts.forEach((geo) => {
    const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    positions.set(pos.array, offset * 3);
    if (nrm) normals.set(nrm.array, offset * 3);
    if (uvs && uv) uvs.set(uv.array, offset * 2);
    offset += pos.count;
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}
